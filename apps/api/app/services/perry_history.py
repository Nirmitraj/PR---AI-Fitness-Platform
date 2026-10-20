from uuid import UUID
from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy import select, func, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.perry_history import PerryConversation, PerryMessage


def _conversation_dict(row: PerryConversation) -> dict:
    return {"id": str(row.id), "title": row.title, "created_at": row.created_at.isoformat(), "updated_at": row.updated_at.isoformat()}


def _message_dict(row: PerryMessage) -> dict:
    return {"id": str(row.id), "role": row.role, "content": row.content, "tools_used": row.tools_used, "created_at": row.created_at.isoformat()}


async def owned_conversation(db: AsyncSession, user_id: UUID, conversation_id: UUID) -> PerryConversation:
    result = await db.execute(select(PerryConversation).where(PerryConversation.id == conversation_id, PerryConversation.user_id == user_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return item


async def list_conversations(db: AsyncSession, user_id: UUID) -> dict:
    rows = (await db.execute(select(PerryConversation).where(PerryConversation.user_id == user_id)
         .order_by(PerryConversation.updated_at.desc(), PerryConversation.id.desc()).limit(30))).scalars().all()
    return {"conversations": [_conversation_dict(x) for x in rows]}


async def conversation_detail(db: AsyncSession, user_id: UUID, conversation_id: UUID) -> dict:
    conv = await owned_conversation(db, user_id, conversation_id)
    messages = (await db.execute(select(PerryMessage).where(PerryMessage.conversation_id == conv.id)
         .order_by(PerryMessage.created_at, PerryMessage.id).limit(250))).scalars().all()
    return {"conversation": _conversation_dict(conv), "messages": [_message_dict(x) for x in messages]}


async def delete_conversation(db: AsyncSession, user_id: UUID, conversation_id: UUID) -> None:
    await owned_conversation(db, user_id, conversation_id)
    await db.execute(delete(PerryConversation).where(PerryConversation.id == conversation_id, PerryConversation.user_id == user_id))
    await db.commit()


async def conversation_context(db: AsyncSession, user_id: UUID, conversation_id: UUID) -> list[dict]:
    conv = await owned_conversation(db, user_id, conversation_id)
    # Fetch newest 8 and reverse: tool context should remain chronologically ordered.
    rows = (await db.execute(select(PerryMessage.role, PerryMessage.content).where(PerryMessage.conversation_id == conv.id)
         .order_by(PerryMessage.created_at.desc(), PerryMessage.id.desc()).limit(8))).all()
    return [{"role": role, "content": content} for role, content in reversed(rows)]


async def persist_turn(db: AsyncSession, user_id: UUID, conversation_id: UUID | None, user_text: str, answer: dict) -> UUID:
    if conversation_id:
        conv = await owned_conversation(db, user_id, conversation_id)
    else:
        conv = PerryConversation(user_id=user_id, title=user_text.strip()[:100])
        db.add(conv)
        await db.flush()
    db.add(PerryMessage(conversation_id=conv.id, role="user", content=user_text, tools_used=[]))
    db.add(PerryMessage(conversation_id=conv.id, role="assistant", content=answer["message"], tools_used=answer.get("tools_used", [])))
    conv.updated_at = datetime.now(timezone.utc)
    await db.commit()
    return conv.id
