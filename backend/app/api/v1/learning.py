"""Learning topics, progress tracking, and quizzes endpoints (SRS 9.6)."""

from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.db.database import get_db
from app.db.models import EducationalResource, LearningProgress, QuizAttempt, User
from app.schemas import ProgressUpdateRequest, QuizAttemptRequest
from app.services.analytics_service import record_event
from app.services.knowledge_base import evaluate_quiz_attempt, get_quizzes, get_topics

router = APIRouter(tags=["Learning & Assessment"])


@router.get("/topics")
def list_topics(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    extras = [
        {
            "topic_id": r.topic_id,
            "title": r.title,
            "source_url": r.source_url,
            "verified": r.verified,
        }
        for r in db.query(EducationalResource)
        .filter(EducationalResource.is_active.is_(True))
        .all()
    ]
    return {"topics": get_topics(extra_resources=extras)}


@router.get("/progress")
def get_progress(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    records = db.query(LearningProgress).filter(LearningProgress.user_id == current_user.id).all()
    return {
        "progress": [
            {
                "topic_id": r.topic_id,
                "completion_status": r.completion_status,
                "updated_at": r.updated_at,
            }
            for r in records
        ]
    }


@router.post("/progress")
def update_progress(
    payload: ProgressUpdateRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = (
        db.query(LearningProgress)
        .filter(
            LearningProgress.user_id == current_user.id,
            LearningProgress.topic_id == payload.topic_id,
        )
        .first()
    )
    if record is None:
        record = LearningProgress(
            user_id=current_user.id,
            topic_id=payload.topic_id,
            completion_status=payload.completion_status,
        )
        db.add(record)
    else:
        record.completion_status = payload.completion_status
    ev_type = "LessonCompleted" if payload.completion_status == "completed" else "LessonOpened"
    record_event(
        db,
        event_type=ev_type,
        feature_name="lessons",
        user_id=current_user.id,
        session_id=x_session_id,
        metadata={"topic_id": payload.topic_id, "status": payload.completion_status},
        commit=False,
    )
    db.commit()
    return {"topic_id": record.topic_id, "completion_status": record.completion_status}


@router.get("/quizzes")
def list_quizzes(_current_user: User = Depends(get_current_user)):
    return {"quizzes": get_quizzes()}


@router.post("/quizzes/{quiz_id}/attempts")
def submit_quiz_attempt(
    quiz_id: str,
    payload: QuizAttemptRequest,
    x_session_id: Optional[str] = Header(default=None, alias="X-Session-Id"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = evaluate_quiz_attempt(quiz_id, payload.submitted_answer)
    if result is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz not found.")

    attempt = QuizAttempt(
        user_id=current_user.id,
        quiz_id=quiz_id,
        submitted_answer=payload.submitted_answer,
        score=result["score"],
    )
    db.add(attempt)
    uid = current_user.id
    record_event(
        db,
        event_type="QuizAttempted",
        feature_name="quizzes",
        user_id=uid,
        session_id=x_session_id,
        metadata={"quiz_id": quiz_id, "correct": result["correct"], "score": result["score"]},
        commit=False,
    )
    if result["correct"]:
        record_event(
            db,
            event_type="QuizCompleted",
            feature_name="quizzes",
            user_id=uid,
            session_id=x_session_id,
            metadata={"quiz_id": quiz_id, "score": result["score"]},
            commit=False,
        )
    db.commit()
    return result

