"""Exercise-selected portfolio: period charts plus all-time personal records."""
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import Exercise, User, Workout, WorkoutExercise, WorkoutSet

router = APIRouter(prefix='/analytics/exercise-portfolio', tags=['Exercise Portfolio'])
Range = Literal['7', '30', '90', '180', '365', 'all']

@router.get('/{exercise_id}')
async def get_exercise_portfolio(
    exercise_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    range: Range = Query(default='30'),
):
    exercise = await db.get(Exercise, exercise_id)
    if exercise is None:
        raise HTTPException(404, 'Exercise not found')

    # All recorded sets are queried so PR statistics always reflect lifetime history.
    # For very large accounts, move all-time PR aggregation to SQL.
    rows = (await db.execute(
        select(Workout.id, Workout.performed_at, WorkoutSet.weight_kg, WorkoutSet.reps)
        .select_from(WorkoutSet)
        .join(WorkoutExercise, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
        .join(Workout, WorkoutExercise.workout_id == Workout.id)
        .where(Workout.user_id == user.id, WorkoutExercise.exercise_id == exercise_id)
        .order_by(Workout.performed_at, Workout.id, WorkoutSet.set_number)
    )).all()
    if not rows:
        raise HTTPException(404, 'No logged sessions for this exercise')

    today = datetime.now(timezone.utc).date()
    first_day = min(row[1].astimezone(timezone.utc).date() for row in rows)
    start = first_day if range == 'all' else today - timedelta(days=int(range) - 1)
    today_exclusive = today + timedelta(days=1)

    daily_volume = defaultdict(Decimal)
    daily_highest = {}
    weekly_workouts = defaultdict(set)
    all_sets = []
    best_1rm = Decimal('0')

    for workout_id, performed_at, weight, reps in rows:
        day = performed_at.astimezone(timezone.utc).date()
        weight = Decimal(str(weight or 0))
        reps = int(reps or 0)
        volume = weight * reps
        if reps > 0:
            all_sets.append({'date': day.isoformat(), 'weight_kg': float(weight), 'reps': reps,
                             'set_volume_kg': float(volume)})
            estimate = (weight if reps == 1 else
                        weight * (1 + Decimal(reps) / Decimal(30)) if 2 <= reps <= 10 else Decimal(0))
            best_1rm = max(best_1rm, estimate)
        if start <= day < today_exclusive:
            daily_volume[day] += volume
            if day not in daily_highest or weight > daily_highest[day]:
                daily_highest[day] = weight
            monday = day - timedelta(days=day.weekday())
            weekly_workouts[monday].add(str(workout_id))

    # A weight PR means the highest logged weight on any set, irrespective of reps.
    best_weight = max((s['weight_kg'] for s in all_sets), default=0)
    top_three = sorted(all_sets, key=lambda s: (-s['weight_kg'], -s['reps'], s['date']))[:3]
    current_sets = sum(1 for _id, at, w, reps in rows if start <= at.astimezone(timezone.utc).date() <= today and reps > 0)
    points = []
    cursor = start
    running = Decimal(0)
    while cursor <= today:
        v = daily_volume[cursor]
        running += v
        points.append({'date': cursor.isoformat(), 'daily_volume_kg': float(v),
                       'cumulative_volume_kg': float(running),
                       'highest_weight_kg': float(daily_highest[cursor]) if cursor in daily_highest else None})
        cursor += timedelta(days=1)
    frequency = [{'week': d.isoformat(), 'workouts': len(ids)} for d, ids in sorted(weekly_workouts.items())]
    return {
        'exercise': {'id': str(exercise.id), 'name': exercise.name},
        'range': range, 'period_days': len(points),
        'summary': {'period_volume_kg': float(running), 'period_sets': current_sets,
                    'weight_pr_kg': best_weight, 'estimated_1rm_kg': float(best_1rm)},
        'top_sets': top_three,
        'points': points,
        'frequency': frequency,
    }
