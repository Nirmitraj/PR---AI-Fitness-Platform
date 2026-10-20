
from collections import Counter, defaultdict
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
    Exercise,
    Workout,
    WorkoutExercise,
    WorkoutSet,
)

DashboardRange = Literal[
    "7", "30", "90", "180", "365", "all"
]

router = APIRouter(
    prefix="/analytics",
    tags=["Analytics"],
)



@router.get("/dashboard")
async def get_dashboard(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    days: DashboardRange = Query(default="30"),
):
    today = datetime.now(timezone.utc).date()

    if days == "all":
        first_workout_at = await db.scalar(
            select(func.min(Workout.performed_at))
            .where(Workout.user_id == user.id)
        )

        if first_workout_at is None:
            start_date = today
        else:
            start_date = first_workout_at.astimezone(
                timezone.utc
            ).date()
    else:
        range_days = int(days)

        start_date = today - timedelta(
            days=range_days - 1
        )

    start_at = datetime.combine(
        start_date,
        time.min,
        tzinfo=timezone.utc,
    )

    end_at = datetime.combine(
        today + timedelta(days=1),
        time.min,
        tzinfo=timezone.utc,
    )

    period_days = (today - start_date).days + 1

    # Only the authenticated user's workouts.
    workouts_result = await db.execute(
        select(Workout)
        .where(
            Workout.user_id == user.id,
            Workout.performed_at >= start_at,
            Workout.performed_at < end_at,
        )
        .order_by(Workout.performed_at.asc())
    )
    workouts = workouts_result.scalars().all()

    # Retrieve only sets belonging to this user.
    sets_result = await db.execute(
        select(
            Workout.performed_at,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            Exercise.id,
            Exercise.name,
            Exercise.muscle_group,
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
        .join(
            Exercise,
            WorkoutExercise.exercise_id == Exercise.id,
        )
        .where(
            Workout.user_id == user.id,
            Workout.performed_at >= start_at,
            Workout.performed_at < end_at,
        )
    )

    rows = sets_result.all()

    daily_volume = defaultdict(Decimal)
    daily_workouts = Counter()
    weekly_workouts = Counter()
    muscle_sets = Counter()
    exercise_sets = Counter()

    # One exercise -> one date -> highest weight
    exercise_progress = defaultdict(dict)
    exercise_names = {}


    for workout in workouts:
        workout_date = workout.performed_at.astimezone(
            timezone.utc
        ).date()

        day = workout_date.isoformat()

        daily_workouts[day] += 1

        week_start = workout_date - timedelta(
            days=workout_date.weekday()
        )

        weekly_workouts[week_start.isoformat()] += 1


    total_volume = Decimal("0")

    for (
        performed_at,
        weight_kg,
        reps,
        exercise_id,
        exercise_name,
        muscle_group,
    ) in rows:
        day = performed_at.astimezone(timezone.utc).date().isoformat()

        weight = Decimal(str(weight_kg or 0))
        repetitions = int(reps or 0)

        volume = weight * repetitions
        total_volume += volume
        daily_volume[day] += volume

        muscle_sets[muscle_group or "Other"] += 1

        exercise_key = str(exercise_id)
        exercise_names[exercise_key] = exercise_name
        exercise_sets[exercise_key] += 1

        previous = exercise_progress[
            exercise_key
        ].get(day)

        if previous is None or weight > previous:
            exercise_progress[exercise_key][day] = weight

    # Include days with no logged workouts.
    volume_series = []
    activity_series = []

    for offset in range(period_days):
        day = (
            start_date + timedelta(days=offset)
        ).isoformat()

        volume_series.append({
            "date": day,
            "volume": float(daily_volume[day]),
        })

        activity_series.append({
            "date": day,
            "count": daily_workouts[day],
        })

    # Include weeks with zero workouts.
    first_monday = start_date - timedelta(
        days=start_date.weekday()
    )

    frequency_series = []
    week = first_monday

    while week <= today:
        key = week.isoformat()
        frequency_series.append({
            "week": key,
            "workouts": weekly_workouts[key],
        })
        week += timedelta(days=7)

    muscle_series = [
        {"muscle": muscle, "sets": count}
        for muscle, count in muscle_sets.most_common()
    ]

    # Return up to 30 frequently trained exercises
    # for the progression selector.
    frequent_exercises = exercise_sets.most_common(30)

    exercise_options = [
        {
            "id": exercise_id,
            "name": exercise_names[exercise_id],
        }
        for exercise_id, _ in frequent_exercises
    ]

    progression = {
        exercise_id: [
            {
                "date": day,
                "weight": float(weight),
            }
            for day, weight in sorted(
                exercise_progress[exercise_id].items()
            )
        ]
        for exercise_id, _ in frequent_exercises
    }

    return {
        "period_days": period_days,
        "summary": {
            "total_workouts": len(workouts),
            "total_volume_kg": float(total_volume),
            "total_sets": len(rows),
            "active_days": len(daily_workouts),
        },
        "volume": volume_series,
        "frequency": frequency_series,
        "muscles": muscle_series,
        "activity": activity_series,
        "exercise_options": exercise_options,
        "progression": progression,
    }
