
from collections import defaultdict
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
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

router = APIRouter(
    prefix="/workout-insights",
    tags=["Workout Insights"],
)

ZERO = Decimal("0")


def set_volume(weight, reps):
    return Decimal(str(weight or 0)) * int(reps or 0)


@router.get("/history")
async def workout_history(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
):
    total = await db.scalar(
        select(func.count(Workout.id)).where(
            Workout.user_id == user.id
        )
    )

    result = await db.execute(
        select(Workout)
        .where(Workout.user_id == user.id)
        .order_by(
            Workout.performed_at.desc(),
            Workout.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )

    workouts = result.scalars().all()
    workout_ids = [workout.id for workout in workouts]

    if not workout_ids:
        return {
            "total": total or 0,
            "limit": limit,
            "offset": offset,
            "workouts": [],
        }

    rows = (
        await db.execute(
            select(
                WorkoutExercise.workout_id,
                WorkoutExercise.id,
                WorkoutSet.weight_kg,
                WorkoutSet.reps,
            )
            .outerjoin(
                WorkoutSet,
                WorkoutSet.workout_exercise_id
                == WorkoutExercise.id,
            )
            .where(
                WorkoutExercise.workout_id.in_(workout_ids)
            )
        )
    ).all()

    stats = defaultdict(
        lambda: {
            "exercise_ids": set(),
            "set_count": 0,
            "volume": ZERO,
        }
    )

    for workout_id, workout_exercise_id, weight, reps in rows:
        item = stats[workout_id]
        item["exercise_ids"].add(workout_exercise_id)

        if reps is not None:
            item["set_count"] += 1
            item["volume"] += set_volume(weight, reps)

    return {
        "total": total or 0,
        "limit": limit,
        "offset": offset,
        "workouts": [
            {
                "id": str(workout.id),
                "name": workout.name,
                "performed_at": workout.performed_at,
                "exercise_count": len(
                    stats[workout.id]["exercise_ids"]
                ),
                "set_count": stats[workout.id]["set_count"],
                "volume_kg": float(
                    stats[workout.id]["volume"]
                ),
            }
            for workout in workouts
        ],
    }


@router.get("/history/{workout_id}")
async def workout_details(
    workout_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    workout = (
        await db.execute(
            select(Workout).where(
                Workout.id == workout_id,
                Workout.user_id == user.id,
            )
        )
    ).scalar_one_or_none()

    if workout is None:
        raise HTTPException(
            status_code=404,
            detail="Workout not found",
        )

    exercise_rows = (
        await db.execute(
            select(
                WorkoutExercise.id,
                WorkoutExercise.position,
                Exercise.name,
                Exercise.catalog_id,
                Exercise.id,
            )
            .join(
                Exercise,
                WorkoutExercise.exercise_id == Exercise.id,
            )
            .where(
                WorkoutExercise.workout_id == workout.id
            )
            .order_by(
                WorkoutExercise.position,
                WorkoutExercise.id,
            )
        )
    ).all()

    exercise_ids = [row[0] for row in exercise_rows]
    sets_by_exercise = defaultdict(list)

    if exercise_ids:
        set_rows = (
            await db.execute(
                select(
                    WorkoutSet.workout_exercise_id,
                    WorkoutSet.set_number,
                    WorkoutSet.weight_kg,
                    WorkoutSet.reps,
                )
                .where(
                    WorkoutSet.workout_exercise_id.in_(
                        exercise_ids
                    )
                )
                .order_by(
                    WorkoutSet.workout_exercise_id,
                    WorkoutSet.set_number,
                )
            )
        ).all()

        for exercise_id, number, weight, reps in set_rows:
            sets_by_exercise[exercise_id].append({
                "set_number": number,
                "weight_kg": float(weight or 0),
                "reps": reps,
                "volume_kg": float(
                    set_volume(weight, reps)
                ),
            })

    exercises = []

    for (
        workout_exercise_id,
        position,
        name,
        catalog_id,
        exercise_id,
    ) in exercise_rows:
        sets = sets_by_exercise[workout_exercise_id]

        exercises.append({
            "exercise_id": str(exercise_id),
            "catalog_id": catalog_id,
            "name": name,
            "position": position,
            "sets": sets,
        })

    return {
        "id": str(workout.id),
        "name": workout.name,
        "performed_at": workout.performed_at,
        "exercises": exercises,
    }


@router.get("/records")
async def personal_records(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(
            Exercise.id,
            Exercise.name,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
            Workout.performed_at,
            Workout.id,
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
            WorkoutSet.reps > 0,
        )
        .order_by(
            Workout.performed_at.asc(),
            Workout.id.asc(),
            WorkoutSet.id.asc(),
        )
    )

    records = {}

    for (
        exercise_id,
        exercise_name,
        weight,
        reps,
        performed_at,
        workout_id,
    ) in result.all():
        weight = Decimal(str(weight or 0))
        reps = int(reps)
        volume = weight * reps
        key = str(exercise_id)

        if key not in records:
            records[key] = {
                "exercise_id": key,
                "exercise_name": exercise_name,
                "heaviest_set": None,
                "highest_volume_set": None,
            }

        entry = {
            "weight_kg": float(weight),
            "reps": reps,
            "volume_kg": float(volume),
            "performed_at": performed_at,
            "workout_id": str(workout_id),
        }

        record = records[key]

        old_heaviest = record["heaviest_set"]

        if (
            old_heaviest is None
            or weight > Decimal(
                str(old_heaviest["weight_kg"])
            )
            or (
                weight == Decimal(
                    str(old_heaviest["weight_kg"])
                )
                and reps > old_heaviest["reps"]
            )
        ):
            record["heaviest_set"] = entry

        old_volume = record["highest_volume_set"]

        if (
            old_volume is None
            or volume > Decimal(
                str(old_volume["volume_kg"])
            )
            or (
                volume == Decimal(
                    str(old_volume["volume_kg"])
                )
                and reps > old_volume["reps"]
            )
        ):
            record["highest_volume_set"] = entry

    return {
        "exercise_count": len(records),
        "records": sorted(
            records.values(),
            key=lambda item: item["exercise_name"].lower(),
        ),
    }
