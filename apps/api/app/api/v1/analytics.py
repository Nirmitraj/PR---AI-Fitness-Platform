
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.fitness import Exercise, Workout

router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"],
)

DB = Annotated[AsyncSession, Depends(get_db)]


@router.get("/overview")
async def analytics_overview(db: DB):
    workout_count = await db.scalar(
        select(func.count(Workout.id))
    )

    exercise_count = await db.scalar(
        select(func.count(Exercise.id))
    )

    return {
        "total_workouts": workout_count or 0,
        "available_exercises": exercise_count or 0,
        "total_volume_kg": 0,
        "personal_records": 0,
    }
