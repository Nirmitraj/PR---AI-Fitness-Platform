
from collections import defaultdict
from datetime import timezone
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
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
    prefix="/analytics/exercises",
    tags=["Exercise Analytics"],
)


@router.get("/{exercise_id}")
async def exercise_analytics(
    exercise_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    # Only expose exercises previously logged by
    # the authenticated user.
    rows = (
        await db.execute(
            select(
                Exercise.name,
                Exercise.muscle_group,
                Workout.id,
                Workout.name,
                Workout.performed_at,
                WorkoutExercise.id,
                WorkoutSet.set_number,
                WorkoutSet.weight_kg,
                WorkoutSet.reps,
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
                Exercise.id == exercise_id,
                WorkoutSet.reps > 0,
            )
            .order_by(
                Workout.performed_at.asc(),
                Workout.id.asc(),
                WorkoutExercise.position.asc(),
                WorkoutSet.set_number.asc(),
            )
        )
    ).all()

    if not rows:
        raise HTTPException(
            status_code=404,
            detail="No exercise history found",
        )

    exercise_name = rows[0][0]
    muscle_group = rows[0][1]

    total_volume = Decimal("0")
    total_reps = 0
    heaviest_weight = Decimal("0")
    best_set_volume = Decimal("0")
    best_estimated_1rm = Decimal("0")

    sessions = {}
    monthly_volume = defaultdict(Decimal)
    daily_highest = {}

    for (
        _name,
        _muscle,
        workout_id,
        workout_name,
        performed_at,
        workout_exercise_id,
        set_number,
        weight_kg,
        reps,
    ) in rows:
        weight = Decimal(str(weight_kg or 0))
        repetitions = int(reps)
        set_volume = weight * repetitions

        # Epley estimate: reasonable for conventional
        # resistance sets of 1-10 repetitions.
        estimated_1rm = (
            weight * (
                Decimal("1")
                + Decimal(repetitions) / Decimal("30")
            )
            if 1 < repetitions <= 10 and weight > 0
            else weight if repetitions == 1 else Decimal("0")
        )

        total_volume += set_volume
        total_reps += repetitions
        heaviest_weight = max(heaviest_weight, weight)
        best_set_volume = max(
            best_set_volume,
            set_volume,
        )
        best_estimated_1rm = max(
            best_estimated_1rm,
            estimated_1rm,
        )

        day = performed_at.astimezone(
            timezone.utc
        ).date().isoformat()

        month = day[:7]
        monthly_volume[month] += set_volume

        existing_highest = daily_highest.get(day)

        if (
            existing_highest is None
            or weight > existing_highest
        ):
            daily_highest[day] = weight

        key = str(workout_id)

        if key not in sessions:
            sessions[key] = {
                "workout_id": key,
                "workout_name": workout_name,
                "performed_at": performed_at,
                "sets": [],
                "volume_kg": Decimal("0"),
            }

        sessions[key]["sets"].append({
            "set_number": set_number,
            "weight_kg": float(weight),
            "reps": repetitions,
            "volume_kg": float(set_volume),
        })

        sessions[key]["volume_kg"] += set_volume

    session_history = []

    for session in sessions.values():
        session_history.append({
            "workout_id": session["workout_id"],
            "workout_name": session["workout_name"],
            "performed_at": session["performed_at"],
            "sets": session["sets"],
            "volume_kg": float(session["volume_kg"]),
        })

    session_history.sort(
        key=lambda item: item["performed_at"],
        reverse=True,
    )

    return {
        "exercise": {
            "id": str(exercise_id),
            "name": exercise_name,
            "muscle_group": muscle_group,
        },
        "summary": {
            "total_sessions": len(sessions),
            "total_sets": len(rows),
            "total_reps": total_reps,
            "total_volume_kg": float(total_volume),
            "heaviest_weight_kg": float(
                heaviest_weight
            ),
            "best_set_volume_kg": float(
                best_set_volume
            ),
            "best_estimated_1rm_kg": float(
                best_estimated_1rm
            ),
        },
        "strength_progression": [
            {
                "date": day,
                "weight_kg": float(weight),
            }
            for day, weight in sorted(
                daily_highest.items()
            )
        ],
        "volume_progression": [
            {
                "month": month,
                "volume_kg": float(volume),
            }
            for month, volume in sorted(
                monthly_volume.items()
            )
        ],
        "recent_sessions": session_history[:20],
    }
