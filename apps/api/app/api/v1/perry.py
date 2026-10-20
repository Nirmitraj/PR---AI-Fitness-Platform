"""Perry read-only database tools plus authenticated persistent conversation endpoints."""
from typing import Annotated
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import User
from app.services.perry_analytics import get_exercise_progress, get_recent_workouts
from app.services.perry_history import list_conversations, conversation_detail, delete_conversation, conversation_context, persist_turn, owned_conversation
from app.agents.perry.orchestrator import answer_question, PerryUpstreamError

router = APIRouter(prefix="/perry", tags=["Perry Intelligence"])

@router.get("/tools/recent-workouts")
async def recent_workouts(user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)], limit: int = Query(default=5, ge=1, le=20)):
    return await get_recent_workouts(db, user_id=user.id, limit=limit)

@router.get("/tools/exercise-progress/{exercise_id}")
async def exercise_progress(exercise_id: UUID, user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)], days: int = Query(default=90, ge=1, le=365)):
    result = await get_exercise_progress(db, user_id=user.id, exercise_id=exercise_id, days=days)
    if result is None:
        raise HTTPException(status_code=404, detail="No logged sets for this exercise")
    return result

class PerryHistoryMessage(BaseModel):
    role: str
    content: str = Field(min_length=1, max_length=1500)

class PerryChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    history: list[PerryHistoryMessage] = Field(default_factory=list, max_length=8)  # legacy voice/chat callers
    conversation_id: UUID | None = None
    persist: bool = False

@router.get("/conversations")
async def conversations(user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)]):
    return await list_conversations(db, user.id)

@router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: UUID, user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)]):
    return await conversation_detail(db, user.id, conversation_id)

@router.delete("/conversations/{conversation_id}", status_code=204)
async def remove_conversation(conversation_id: UUID, user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)]):
    await delete_conversation(db, user.id, conversation_id)

@router.post("/chat")
async def chat(payload: PerryChatRequest, user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)]):
    # Persistent chats use server-stored history only, never caller-controlled prior messages.
    if payload.conversation_id is not None:
        history = await conversation_context(db, user.id, payload.conversation_id)
    elif payload.persist:
        history = []
    else:
        history = [m.model_dump() for m in payload.history]
    try:
        result = await answer_question(db, user, payload.message, history)
        if payload.persist or payload.conversation_id is not None:
            result["conversation_id"] = str(await persist_turn(db, user.id, payload.conversation_id, payload.message, result))
        return result
    except PerryUpstreamError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
