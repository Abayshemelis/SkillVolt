"""AI Assistant endpoints: chat, voice, image, feedback (SRS 9.4)."""

import asyncio
import json
import logging
import time
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Header, HTTPException, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.core.config import get_settings
from app.core.security import enforce_rate_limit, validate_image_bytes
from app.db.database import SessionLocal, get_db
from app.db.models import Conversation, FeedbackRecord, Message, User
from app.schemas import AIResponseSchema, ChatRequest, FeedbackRequest, TTSRequest
from app.services.ai_engine import TeachingRequest, teaching_engine
from app.services.analytics_service import record_event
from app.services.notification_service import notify_admin
from app.services.speech_service import (
    get_speech_capabilities,
    server_asr_supports,
    synthesize_speech,
    synthesize_speech_with_meta,
    transcribe_uploaded_audio,
    validate_audio_upload,
)
from app.services.vision_service import analyze_tech_image

logger = logging.getLogger("skillvolt.assistant")
router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


def _persist_turn(
    db: Session,
    user: Optional[User],
    conversation_id: Optional[str],
    user_text: str,
    input_type: str,
    ai_dict: dict,
    *,
    commit: bool = True,
) -> tuple[Optional[str], Optional[str]]:
    """Persist conversation turn strictly for a conversation owned by the authenticated user."""
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    conv: Optional[Conversation] = None
    if conversation_id:
        conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
        if conv is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        if conv.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have access to this conversation.",
            )
    else:
        title = user_text[:60] + ("..." if len(user_text) > 60 else "")
        conv = Conversation(user_id=user.id, title=title or "Learning Session")
        db.add(conv)
        db.flush()

    user_msg = Message(
        conversation_id=conv.id,
        sender="user",
        content=user_text,
        input_type=input_type,
    )
    ai_msg = Message(
        conversation_id=conv.id,
        sender="assistant",
        content=ai_dict["answer"],
        input_type="text",
        metadata_json=json.dumps({
            "examples": ai_dict.get("examples", []),
            "steps": ai_dict.get("steps", []),
            "analogy": ai_dict.get("analogy"),
            "suggested_follow_up": ai_dict.get("suggested_follow_up", []),
        }),
    )
    db.add(user_msg)
    db.add(ai_msg)
    if commit:
        db.commit()
    else:
        db.flush()
    return conv.id, ai_msg.id


def _prepare_chat_request(
    db: Session,
    current_user: User,
    payload: ChatRequest,
) -> TeachingRequest:
    history = [{"sender": m.sender, "content": m.content} for m in payload.history]
    if payload.conversation_id:
        conv = db.query(Conversation).filter(Conversation.id == payload.conversation_id).first()
        if conv is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
        if conv.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
        if not history:
            history = [{"sender": m.sender, "content": m.content} for m in conv.messages[-8:]]

    return TeachingRequest(
        message=payload.message,
        explanation_language=payload.explanation_language,
        learning_level=payload.learning_level,
        technical_term_mode=payload.technical_term_mode,
        action=payload.action,
        history=history,
    )


def _finalize_chat_response(
    db: Session,
    current_user: User,
    payload: ChatRequest,
    x_session_id: Optional[str],
    result,
) -> dict:
    data = result.to_dict()
    conv_id, msg_id = _persist_turn(
        db,
        current_user,
        payload.conversation_id,
        payload.message,
        "text",
        data,
        commit=False,
    )
    record_event(
        db,
        event_type="AITutorUsed",
        feature_name="ai_tutor",
        user_id=current_user.id if current_user else None,
        session_id=x_session_id,
        language_code=payload.explanation_language,
        metadata={
            "action": payload.action,
            "input_type": "text",
            "learning_level": payload.learning_level,
            "technical_term_mode": payload.technical_term_mode,
        },
        commit=True,
    )
    data["conversation_id"] = conv_id
    data["message_id"] = msg_id
    return AIResponseSchema(**data).model_dump()


@router.post("/chat", response_model=AIResponseSchema, dependencies=[Depends(enforce_rate_limit)])
async def submit_chat_question(
    payload: ChatRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = _prepare_chat_request(db, current_user, payload)
    result = await teaching_engine.teach(req)
    return AIResponseSchema(**_finalize_chat_response(db, current_user, payload, x_session_id, result))


def _finalize_stream_chat_response(
    user_id: str,
    payload: ChatRequest,
    x_session_id: Optional[str],
    result,
) -> dict:
    """Persist streamed turn using a dedicated short-lived DB session after LLM finishes."""
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        return _finalize_chat_response(db, user, payload, x_session_id, result)
    finally:
        db.close()


@router.post("/chat/stream", dependencies=[Depends(enforce_rate_limit)])
async def submit_chat_question_stream(
    payload: ChatRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Stream AI explanation text live via SSE and persist the finalized turn."""
    req = _prepare_chat_request(db, current_user, payload)
    user_id = current_user.id

    async def event_stream():
        t_start = time.perf_counter()
        try:
            async for item in teaching_engine.teach_stream(req):
                if item.get("type") == "delta":
                    yield f"data: {json.dumps({'type': 'delta', 'text': item['text']}, ensure_ascii=False)}\n\n"
                elif item.get("type") == "response":
                    validated = await asyncio.to_thread(
                        _finalize_stream_chat_response,
                        user_id,
                        payload,
                        x_session_id,
                        item["response"],
                    )
                    elapsed_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
                    logger.info(
                        "chat_stream lang=%s provider=%s elapsed_ms=%.1f",
                        payload.explanation_language,
                        validated.get("provider_mode"),
                        elapsed_ms,
                    )
                    yield f"data: {json.dumps({'type': 'done', 'response': validated, 'elapsed_ms': elapsed_ms}, ensure_ascii=False)}\n\n"
        except Exception as exc:
            yield f"data: {json.dumps({'type': 'error', 'detail': str(exc) or 'Failed to stream response.'})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/speech-capabilities")
def speech_capabilities(
    language: str = "am",
    _current_user: User = Depends(get_current_user),
):
    """Expose browser vs server ASR mode for the learning UI."""
    return get_speech_capabilities(language)


@router.post("/voice", dependencies=[Depends(enforce_rate_limit)])
async def submit_voice_question(
    audio: Optional[UploadFile] = File(default=None),
    transcript: Optional[str] = Form(default=None),
    explanation_language: str = Form(default="en"),
    learning_level: str = Form(default="beginner"),
    technical_term_mode: str = Form(default="mixed"),
    conversation_id: Optional[str] = Form(default=None),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    asr_provider_used = "browser_transcript"
    raw_audio: Optional[bytes] = None
    audio_mime = "audio/webm"

    if audio is not None:
        raw_audio = await audio.read()
        audio_mime = validate_audio_upload(
            raw_audio, audio.content_type, settings.max_audio_size_mb
        )

    clean_transcript = (transcript or "").strip()

    # Prefer server-side Ethio-ASR for Amharic when audio is present
    if raw_audio and server_asr_supports(explanation_language):
        try:
            asr_result = transcribe_uploaded_audio(
                raw_audio, audio_mime, explanation_language
            )
            clean_transcript = asr_result.text
            asr_provider_used = asr_result.provider
        except HTTPException:
            # If a browser/client transcript was also provided, keep text fallback (FR-29)
            if not clean_transcript:
                raise

    if not clean_transcript:
        return {
            "status": "transcription_unavailable",
            "message": (
                "No spoken text was recognized. Please try speaking again or type your question."
                if explanation_language == "am"
                else "No spoken text transcript was received. Please use browser speech recognition "
                "or type your question in the text box."
            ),
            "speech_capabilities": get_speech_capabilities(explanation_language),
        }

    req = TeachingRequest(
        message=clean_transcript,
        explanation_language=explanation_language,
        learning_level=learning_level,
        technical_term_mode=technical_term_mode,
    )
    result = await teaching_engine.teach(req)
    data = result.to_dict()
    conv_id, msg_id = _persist_turn(
        db, current_user, conversation_id, clean_transcript, "voice", data
    )
    record_event(
        db,
        event_type="SpeechToTextUsed",
        feature_name="speech_to_text",
        user_id=current_user.id if current_user else None,
        session_id=x_session_id,
        language_code=explanation_language,
        metadata={"asr_provider": asr_provider_used, "has_audio": bool(raw_audio)},
        commit=False,
    )
    record_event(
        db,
        event_type="AITutorUsed",
        feature_name="ai_tutor",
        user_id=current_user.id if current_user else None,
        session_id=x_session_id,
        language_code=explanation_language,
        metadata={"action": "explain", "input_type": "voice", "learning_level": learning_level},
    )
    data["conversation_id"] = conv_id
    data["message_id"] = msg_id
    data["transcript"] = clean_transcript
    data["asr_provider"] = asr_provider_used
    data["speech_capabilities"] = get_speech_capabilities(explanation_language)
    return data


@router.post("/image", response_model=AIResponseSchema, dependencies=[Depends(enforce_rate_limit)])
async def submit_image_question(
    image: UploadFile = File(...),
    question: str = Form(default=""),
    explanation_language: str = Form(default="en"),
    learning_level: str = Form(default="beginner"),
    conversation_id: Optional[str] = Form(default=None),
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    content = await image.read()
    mime_type = validate_image_bytes(content, image.content_type, settings.max_image_size_mb)

    data = await analyze_tech_image(
        image_bytes=content,
        mime_type=mime_type,
        question=question,
        language_code=explanation_language,
        learning_level=learning_level,
    )
    user_label = question.strip() or f"[Uploaded screenshot: {image.filename or 'image'}]"
    conv_id, msg_id = _persist_turn(db, current_user, conversation_id, user_label, "image", data)
    record_event(
        db,
        event_type="AITutorUsed",
        feature_name="image_analysis",
        user_id=current_user.id if current_user else None,
        session_id=x_session_id,
        language_code=explanation_language,
        metadata={"action": "explain", "input_type": "image", "learning_level": learning_level},
    )
    data["conversation_id"] = conv_id
    data["message_id"] = msg_id
    return AIResponseSchema(**data)


_FEEDBACK_LABELS = {
    "ai_answer": "AI Answer",
    "language_quality": "Language Quality",
    "topic_request": "Topic Request",
    "bug_report": "Bug Report",
    "suggestion": "Suggestion",
}


def _emit_feedback_admin_alert(
    db: Session,
    *,
    record: FeedbackRecord,
    learner: User,
    comment: Optional[str],
    background_tasks: BackgroundTasks,
) -> None:
    cat_label = _FEEDBACK_LABELS.get(record.category, "Feedback")
    sender = learner.full_name or learner.email
    summary = f"{sender} rated {record.rating}" + (f": {comment}" if comment else "")
    notify_admin(
        db,
        kind="feedback_submitted",
        title=f"New Feedback ({cat_label})",
        body=summary,
        target_section="feedback",
        reference_id=record.id,
        background_tasks=background_tasks,
    )


@router.post(
    "/feedback",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit)],
)
def submit_feedback(
    payload: FeedbackRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    comment = payload.comment.strip() if payload.comment else None
    if not payload.message_id and payload.category != "ai_answer" and (not comment or len(comment) < 5):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter at least 5 characters describing your feedback.",
        )

    existing = None
    if payload.message_id:
        target_msg = db.query(Message).filter(Message.id == payload.message_id).first()
        if target_msg is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target message not found.",
            )
        target_conv = (
            db.query(Conversation)
            .filter(Conversation.id == target_msg.conversation_id)
            .first()
        )
        if target_conv is None or target_conv.user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only submit feedback for your own conversation messages.",
            )
        existing = (
            db.query(FeedbackRecord)
            .filter(
                FeedbackRecord.user_id == current_user.id,
                FeedbackRecord.message_id == payload.message_id,
            )
            .order_by(FeedbackRecord.created_at.desc())
            .first()
        )
    if existing is not None:
        had_comment = bool(existing.comment)
        existing.rating = payload.rating
        if comment:
            existing.comment = comment
        existing.category = "ai_answer"
        existing.status = "new"
        if comment and not had_comment:
            _emit_feedback_admin_alert(
                db,
                record=existing,
                learner=current_user,
                comment=comment,
                background_tasks=background_tasks,
            )
        db.commit()
        return {"status": "recorded", "id": existing.id, "category": existing.category}

    category = "ai_answer" if payload.message_id else payload.category
    record = FeedbackRecord(
        user_id=current_user.id,
        message_id=payload.message_id,
        category=category,
        rating=payload.rating,
        comment=comment or None,
        status="new",
    )
    db.add(record)
    db.flush()
    _emit_feedback_admin_alert(
        db,
        record=record,
        learner=current_user,
        comment=comment,
        background_tasks=background_tasks,
    )
    db.commit()
    return {"status": "recorded", "id": record.id, "category": record.category}


@router.get("/feedback")
def list_my_feedback(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return ONLY the signed-in learner's own feedback submissions and any admin replies."""
    rows = (
        db.query(FeedbackRecord)
        .filter(FeedbackRecord.user_id == current_user.id)
        .order_by(FeedbackRecord.created_at.desc())
        .limit(50)
        .all()
    )
    msg_ids = {r.message_id for r in rows if r.message_id}
    msgs_by_id = (
        {m.id: m for m in db.query(Message).filter(Message.id.in_(msg_ids)).all()}
        if msg_ids
        else {}
    )
    conv_ids = {m.conversation_id for m in msgs_by_id.values()}
    convs_by_id = (
        {
            c.id: c
            for c in db.query(Conversation)
            .filter(Conversation.id.in_(conv_ids), Conversation.user_id == current_user.id)
            .all()
        }
        if conv_ids
        else {}
    )

    items = []
    for r in rows:
        ai_msg = msgs_by_id.get(r.message_id) if r.message_id else None
        conv = convs_by_id.get(ai_msg.conversation_id) if ai_msg else None
        items.append(
            {
                "id": r.id,
                "category": getattr(r, "category", None) or ("ai_answer" if r.message_id else "suggestion"),
                "rating": r.rating,
                "comment": r.comment,
                "status": r.status or "new",
                "admin_reply": r.admin_reply,
                "replied_at": r.replied_at.isoformat() if r.replied_at else None,
                "created_at": r.created_at.isoformat(),
                "conversation_title": conv.title if conv else None,
            }
        )
    return {"feedback": items}


def _record_tts_event_bg(
    user_id: Optional[str],
    session_id: Optional[str],
    language_code: str,
) -> None:
    """Persist TTS analytics after audio bytes are already sent to the learner."""
    db = SessionLocal()
    try:
        record_event(
            db,
            event_type="TextToSpeechUsed",
            feature_name="text_to_speech",
            user_id=user_id,
            session_id=session_id,
            language_code=language_code,
            metadata={"provider": "server_tts"},
        )
    except Exception:
        pass
    finally:
        db.close()


@router.post("/tts", dependencies=[Depends(enforce_rate_limit)])
async def text_to_speech(
    payload: TTSRequest,
    background_tasks: BackgroundTasks,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
):
    t_start = time.perf_counter()
    audio_bytes, media_type, provider_used = await synthesize_speech_with_meta(
        payload.text, payload.language
    )
    elapsed_ms = round((time.perf_counter() - t_start) * 1000.0, 1)
    logger.info(
        "tts lang=%s provider=%s chars=%d bytes=%d elapsed_ms=%.1f",
        payload.language,
        provider_used,
        len(payload.text),
        len(audio_bytes),
        elapsed_ms,
    )
    if payload.log_usage:
        background_tasks.add_task(
            _record_tts_event_bg,
            current_user.id if current_user else None,
            x_session_id,
            payload.language,
        )
    return Response(
        content=audio_bytes,
        media_type=media_type,
        headers={
            "X-TTS-Provider": provider_used,
            "Server-Timing": f'tts;dur={elapsed_ms};desc="{provider_used}"',
        },
    )

