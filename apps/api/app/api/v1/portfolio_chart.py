
from collections import defaultdict
from datetime import datetime, timedelta, timezone, time
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import (
    User,
    Workout,
    WorkoutExercise,
    WorkoutSet,
)

router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"],
)

Range = Literal["7", "30", "90", "180", "365", "all"]


@router.get("/portfolio-chart")
async def portfolio_chart(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    range: Range = Query(default="30"),
):
    today = datetime.now(timezone.utc).date()

    if range == "all":
        first_workout = await db.scalar(
            select(func.min(Workout.performed_at))
            .where(Workout.user_id == user.id)
        )
        start_date = (
            first_workout.astimezone(timezone.utc).date()
            if first_workout
            else today
        )
        previous_start = None
    else:
        days = int(range)
        start_date = today - timedelta(days=days - 1)
        previous_start = start_date - timedelta(days=days)

    query_start = previous_start or start_date
    start_at = datetime.combine(
        query_start, time.min, tzinfo=timezone.utc
    )
    end_at = datetime.combine(
        today + timedelta(days=1),
        time.min,
        tzinfo=timezone.utc,
    )

    # Aggregate in PostgreSQL instead of returning
    # every individual set to Python.
    utc_day = func.date(
        func.timezone("UTC", Workout.performed_at)
    )

    volume_expression = (
        func.coalesce(WorkoutSet.weight_kg, 0)
        * func.coalesce(WorkoutSet.reps, 0)
    )

    result = await db.execute(
        select(
            utc_day.label("day"),
            func.sum(volume_expression).label("volume"),
        )
        .select_from(WorkoutSet)
        .join(
            WorkoutExercise,
            WorkoutSet.workout_exercise_id
            == WorkoutExercise.id,
        )
        .join(
            Workout,
            WorkoutExercise.workout_id == Workout.id,
        )
        .where(
            Workout.user_id == user.id,
            Workout.performed_at >= start_at,
            Workout.performed_at < end_at,
        )
        .group_by(utc_day)
        .order_by(utc_day)
    )

    daily = defaultdict(lambda: Decimal("0"))

    for day, volume in result.all():
        daily[day] += Decimal(str(volume or 0))

    current_total = Decimal("0")
    previous_total = Decimal("0")

    points = []
    running_total = Decimal("0")

    current_day = start_date

    while current_day <= today:
        day_volume = daily[current_day]
        current_total += day_volume
        running_total += day_volume

        points.append({
            "date": current_day.isoformat(),
            "daily_volume_kg": float(day_volume),
            "cumulative_volume_kg": float(running_total),
        })

        current_day += timedelta(days=1)

    if previous_start is not None:
        current_day = previous_start

        while current_day < start_date:
            previous_total += daily[current_day]
            current_day += timedelta(days=1)

    percent_change = None

    if previous_start is not None and previous_total > 0:
        percent_change = float(
            (current_total - previous_total)
            / previous_total
            * 100
        )

    return {
        "range": range,
        "start_date": start_date.isoformat(),
        "end_date": today.isoformat(),
        "total_volume_kg": float(current_total),
        "previous_total_kg": (
            float(previous_total)
            if previous_start is not None
            else None
        ),
        "percent_change": percent_change,
        "points": points,
    }
