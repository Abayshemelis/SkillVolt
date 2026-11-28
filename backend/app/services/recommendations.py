"""Learning recommendations based on progress and quiz activity (FR-48)."""

from typing import Any, Dict, List, Set

from sqlalchemy.orm import Session

from app.db.models import LearningProgress, QuizAttempt, UserPreference
from app.services.knowledge_base import LEARNING_TOPICS, QUIZZES


def build_recommendations(
    db: Session,
    user_id: str,
    limit: int = 4,
) -> List[Dict[str, Any]]:
    """Recommend topics the learner has not completed, prioritizing weak quiz areas."""
    completed: Set[str] = {
        row.topic_id
        for row in db.query(LearningProgress)
        .filter(
            LearningProgress.user_id == user_id,
            LearningProgress.completion_status == "completed",
        )
        .all()
    }

    weak_topics: Set[str] = set()
    attempts = db.query(QuizAttempt).filter(QuizAttempt.user_id == user_id).all()
    quiz_by_id = {q["id"]: q for q in QUIZZES}
    for attempt in attempts:
        quiz = quiz_by_id.get(attempt.quiz_id)
        if quiz and attempt.score < 100:
            weak_topics.add(quiz["topic_id"])

    pref = db.query(UserPreference).filter(UserPreference.user_id == user_id).first()
    language_code = pref.language_code if pref else "en"
    is_am = language_code == "am"

    ranked: List[tuple[int, Dict[str, Any]]] = []
    for topic in LEARNING_TOPICS:
        if topic["id"] in completed:
            continue
        score = 10
        if topic["id"] in weak_topics:
            score += 50
        # Prefer core literacy for beginners / empty history
        if topic["id"] == "computer-fundamentals" and not attempts:
            score += 20
        ranked.append(
            (
                score,
                {
                    "topic_id": topic["id"],
                    "title": topic["title_am"] if is_am else topic["title"],
                    "category": topic["category"],
                    "reason": (
                        ("በፈተና ላይ ማጠናከር ይመከራል" if is_am else "Strengthen this topic after quiz practice")
                        if topic["id"] in weak_topics
                        else (
                            "ቀጣይ የሚመከር ርዕስ" if is_am else "Recommended next learning topic"
                        )
                    ),
                    "sample_question": (
                        topic["sample_question_am"] if is_am else topic["sample_question"]
                    ),
                },
            )
        )

    ranked.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in ranked[:limit]]


def summarize_quiz_history(db: Session, user_id: str, limit: int = 10) -> List[Dict[str, Any]]:
    """Return recent quiz attempts with topic labels."""
    quiz_by_id = {q["id"]: q for q in QUIZZES}
    rows = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id)
        .order_by(QuizAttempt.created_at.desc())
        .limit(limit)
        .all()
    )
    results = []
    for row in rows:
        quiz = quiz_by_id.get(row.quiz_id, {})
        results.append(
            {
                "id": row.id,
                "quiz_id": row.quiz_id,
                "topic_id": quiz.get("topic_id"),
                "question": quiz.get("question"),
                "submitted_answer": row.submitted_answer,
                "score": row.score,
                "correct": row.score >= 100,
                "created_at": row.created_at,
            }
        )
    return results
