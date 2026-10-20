"""Read-only, user-scoped workout analytics for Perry."""
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.fitness import Exercise, Workout, WorkoutExercise, WorkoutSet


def _set_dict(weight: Decimal, reps: int, set_number: int) -> dict:
    weight = Decimal(str(weight))
    return {
        "set_number": int(set_number),
        "weight_kg": float(weight),
        "reps": int(reps),
        "volume_kg": float(weight * int(reps)),
    }


async def get_recent_workouts(
    db: AsyncSession, *, user_id: UUID, limit: int = 5
) -> dict:
    """Return the authenticated user's recent workouts, including all saved sets."""
    limit = max(1, min(limit, 20))
    workouts = (await db.execute(
        select(Workout)
        .where(Workout.user_id == user_id)
        .order_by(Workout.performed_at.desc(), Workout.id.desc())
        .limit(limit)
    )).scalars().all()
    if not workouts:
        return {"workouts": [], "count": 0}

    ids = [workout.id for workout in workouts]
    rows = (await db.execute(
        select(
            WorkoutExercise.workout_id,
            WorkoutExercise.id,
            WorkoutExercise.position,
            Exercise.id,
            Exercise.name,
            WorkoutSet.set_number,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
        )
        .select_from(WorkoutExercise)
        .join(Exercise, WorkoutExercise.exercise_id == Exercise.id)
        .outerjoin(WorkoutSet, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .where(WorkoutExercise.workout_id.in_(ids))
        .order_by(WorkoutExercise.position, WorkoutSet.set_number)
    )).all()

    output = {}
    for workout in workouts:
        output[workout.id] = {
            "workout_id": str(workout.id),
            "name": workout.name,
            "performed_at": workout.performed_at.isoformat(),
            "exercises": [],
            "total_volume_kg": 0.0,
        }

    exercise_map = {}
    for workout_id, workout_exercise_id, position, exercise_id, name, set_number, weight, reps in rows:
        workout_data = output[workout_id]
        if workout_exercise_id not in exercise_map:
            entry = {
                "exercise_id": str(exercise_id),
                "name": name,
                "position": position,
                "sets": [],
            }
            exercise_map[workout_exercise_id] = entry
            workout_data["exercises"].append(entry)
        if set_number is not None:
            item = _set_dict(weight, reps, set_number)
            exercise_map[workout_exercise_id]["sets"].append(item)
            workout_data["total_volume_kg"] += item["volume_kg"]

    return {"workouts": list(output.values()), "count": len(workouts)}


async def get_exercise_progress(
    db: AsyncSession, *, user_id: UUID, exercise_id: UUID, days: int = 90
) -> dict | None:
    """All-time PRs and time-window sessions for a recorded exercise.

    Returns None if the authenticated user has no recorded sets for this exercise.
    Estimated 1RM follows PR's existing formula: Epley for 2–10 reps.
    """
    days = max(1, min(days, 365))
    rows = (await db.execute(
        select(
            Exercise.name,
            Workout.id,
            Workout.performed_at,
            WorkoutSet.set_number,
            WorkoutSet.weight_kg,
            WorkoutSet.reps,
        )
        .select_from(WorkoutSet)
        .join(WorkoutExercise, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .join(Workout, WorkoutExercise.workout_id == Workout.id)
        .join(Exercise, WorkoutExercise.exercise_id == Exercise.id)
        .where(Workout.user_id == user_id, WorkoutExercise.exercise_id == exercise_id)
        .order_by(Workout.performed_at, Workout.id, WorkoutSet.set_number)
    )).all()
    if not rows:
        return None

    now = datetime.now(timezone.utc)
    start = now - timedelta(days=days)
    max_weight = Decimal("0")
    best_1rm = Decimal("0")
    period_volume = Decimal("0")
    period_sets = 0
    sessions: dict[UUID, dict] = {}

    for name, workout_id, performed_at, set_number, weight, reps in rows:
        weight = Decimal(str(weight))
        reps = int(reps)
        max_weight = max(max_weight, weight)
        if reps == 1:
            best_1rm = max(best_1rm, weight)
        elif 2 <= reps <= 10:
            best_1rm = max(best_1rm, weight * (Decimal("1") + Decimal(reps) / Decimal("30")))
        if performed_at < start or performed_at > now:
            continue
        if workout_id not in sessions:
            sessions[workout_id] = {
                "workout_id": str(workout_id),
                "performed_at": performed_at.isoformat(),
                "sets": [],
            }
        sessions[workout_id]["sets"].append(_set_dict(weight, reps, set_number))
        period_sets += 1
        period_volume += weight * reps

    return {
        "exercise": {"id": str(exercise_id), "name": rows[0][0]},
        "period_days": days,
        "all_time_weight_pr_kg": float(max_weight),
        "all_time_estimated_1rm_kg": float(best_1rm),
        "period_volume_kg": float(period_volume),
        "period_sets": period_sets,
        "period_sessions": len(sessions),
        "sessions": list(sessions.values()),
        "metrics_note": "Estimated 1RM uses Epley for 2–10 reps; 1-rep sets use actual weight. PRs are all-time; session metrics use the requested window.",
    }
