
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db

from app.core.current_user import get_current_user
from app.models.fitness import User

router = APIRouter(
    prefix="/users",
    tags=["Users"],
)


class CurrentUserResponse(BaseModel):
    id: UUID
    clerk_user_id: str
    authenticated: bool = True


@router.get(
    "/me",
    response_model=CurrentUserResponse,
)
async def get_me(
    user: Annotated[
        User,
        Depends(get_current_user),
    ],
):
    return CurrentUserResponse(
        id=user.id,
        clerk_user_id=user.clerk_user_id,
    )

class WeightPreferenceUpdate(BaseModel):
    weight_unit: Literal["kg", "lbs"]


@router.get("/me/preferences")
async def get_preferences(
    user: Annotated[User, Depends(get_current_user)],
):
    return {
        "weight_unit": user.weight_unit,
    }


@router.patch("/me/preferences")
async def update_preferences(
    payload: WeightPreferenceUpdate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    try:
        user.weight_unit = payload.weight_unit

        await db.commit()
        await db.refresh(user)

        return {
            "weight_unit": user.weight_unit,
        }

    except Exception:
        await db.rollback()
        raise
