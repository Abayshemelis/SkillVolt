"""Learner dashboard: progress, history, quiz results, recommendations (SRS 5.1 D)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.v1.deps import get_current_user
from app.db.database import get_db
from app.db.models import Conversation, LearningProgress, User
from app.services.knowledge_base import LEARNING_TOPICS
from app.services.recommendations import build_recommendations, summarize_quiz_history

router = APIRouter(prefix="/dashboard", tags=["Learner Dashboard"])


@router.get("")
def get_dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    topic_map = {t["id"]: t for t in LEARNING_TOPICS}
    progress_rows = (
        db.query(LearningProgress)
        .filter(LearningProgress.user_id == current_user.id)
        .order_by(LearningProgress.updated_at.desc())
        .all()
    )
    progress = [
        {
            "topic_id": row.topic_id,
            "title": topic_map.get(row.topic_id, {}).get("title", row.topic_id),
            "completion_status": row.completion_status,
            "updated_at": row.updated_at,
        }
        for row in progress_rows
    ]

    conversation_count = (
        db.query(Conversation).filter(Conversation.user_id == current_user.id).count()
    )
    conversations = (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.created_at.desc())
        .limit(8)
        .all()
    )
    recent_conversations = [
        {"id": c.id, "title": c.title, "created_at": c.created_at} for c in conversations
    ]

    quiz_results = summarize_quiz_history(db, current_user.id)
    recommendations = build_recommendations(db, current_user.id)

    completed_count = sum(1 for p in progress if p["completion_status"] == "completed")
    return {
        "user": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
            "picture_url": current_user.picture_url,
            "role": current_user.role,
            "last_login_at": current_user.last_login_at,
        },
        "stats": {
            "completed_topics": completed_count,
            "tracked_topics": len(progress),
            "conversation_count": conversation_count,
            "quiz_attempts": len(quiz_results),
        },
        "progress": progress,
        "recent_conversations": recent_conversations,
        "quiz_results": quiz_results,
        "recommendations": recommendations,
    }
