"""Authenticated, persistent exercise watchlists for the Portfolio sidebar."""
from collections import defaultdict
from decimal import Decimal
from typing import Annotated
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import User, Exercise, Workout, WorkoutExercise, WorkoutSet
from app.models.portfolio_lists import PortfolioList, PortfolioListItem

router = APIRouter(prefix='/portfolio-lists', tags=['Portfolio Lists'])
CurrentUser = Annotated[User, Depends(get_current_user)]
DB = Annotated[AsyncSession, Depends(get_db)]

class ListCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)

class ItemCreate(BaseModel):
    exercise_id: UUID

async def require_list(db: AsyncSession, user_id: UUID, list_id: UUID) -> PortfolioList:
    item = await db.scalar(select(PortfolioList).where(PortfolioList.id == list_id, PortfolioList.user_id == user_id))
    if item is None:
        raise HTTPException(404, 'List not found')
    return item

async def list_payload(db: AsyncSession, user_id: UUID):
    lists = (await db.scalars(select(PortfolioList).where(PortfolioList.user_id == user_id).order_by(PortfolioList.created_at, PortfolioList.id))).all()
    if not lists:
        return []
    list_ids = [li.id for li in lists]
    entries = (await db.execute(
        select(PortfolioListItem.list_id, Exercise.id, Exercise.name)
        .join(Exercise, PortfolioListItem.exercise_id == Exercise.id)
        .where(PortfolioListItem.list_id.in_(list_ids))
        .order_by(PortfolioListItem.position, Exercise.name)
    )).all()
    exercise_ids = {row[1] for row in entries}
    sessions = defaultdict(dict)
    if exercise_ids:
        rows = (await db.execute(
            select(WorkoutExercise.exercise_id, Workout.id, Workout.performed_at, WorkoutSet.weight_kg, WorkoutSet.reps)
            .select_from(WorkoutSet)
            .join(WorkoutExercise, WorkoutSet.workout_exercise_id == WorkoutExercise.id)
            .join(Workout, WorkoutExercise.workout_id == Workout.id)
            .where(Workout.user_id == user_id, WorkoutExercise.exercise_id.in_(exercise_ids))
            .order_by(Workout.performed_at, Workout.id)
        )).all()
        for ex_id, workout_id, performed_at, weight, reps in rows:
            key = str(workout_id)
            candidate = (Decimal(str(weight or 0)), int(reps or 0), performed_at)
            previous = sessions[ex_id].get(key)
            if previous is None or (candidate[0], candidate[1]) > (previous[0], previous[1]):
                sessions[ex_id][key] = candidate
    summaries = {}
    for ex_id, per_workout in sessions.items():
        ordered = sorted(per_workout.values(), key=lambda s: s[2])
        first, latest = ordered[0], ordered[-1]
        summaries[ex_id] = {
            'net_weight_change_kg': float(latest[0] - first[0]),
            'first_weight_kg': float(first[0]), 'latest_weight_kg': float(latest[0]),
            'first_reps': first[1], 'latest_reps': latest[1],
            'net_reps_change': latest[1] - first[1],
        }
    result = [{'id': str(li.id), 'name': li.name, 'items': []} for li in lists]
    by_id = {li['id']: li for li in result}
    for list_id, exercise_id, name in entries:
        by_id[str(list_id)]['items'].append({
            'exercise_id': str(exercise_id), 'name': name,
            **summaries.get(exercise_id, {
                'net_weight_change_kg': None, 'first_weight_kg': None,
                'latest_weight_kg': None, 'first_reps': None,
                'latest_reps': None, 'net_reps_change': None,
            }),
        })
    return result

@router.get('')
async def get_lists(user: CurrentUser, db: DB):
    return {'lists': await list_payload(db, user.id)}

@router.get('/exercises')
async def find_logged_exercises(user: CurrentUser, db: DB, search: str = Query(default='', max_length=100)):
    stmt = (select(Exercise.id, Exercise.name)
            .join(WorkoutExercise, WorkoutExercise.exercise_id == Exercise.id)
            .join(Workout, WorkoutExercise.workout_id == Workout.id)
            .where(Workout.user_id == user.id)
            .distinct().order_by(Exercise.name).limit(100))
    if search.strip():
        stmt = stmt.where(Exercise.name.ilike(f'%{search.strip()}%'))
    rows = (await db.execute(stmt)).all()
    return {'exercises': [{'id': str(id), 'name': name} for id, name in rows]}

@router.post('', status_code=201)
async def create_list(payload: ListCreate, user: CurrentUser, db: DB):
    name = payload.name.strip()
    if not name:
        raise HTTPException(422, 'List name cannot be blank')
    item = PortfolioList(user_id=user.id, name=name)
    db.add(item)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, 'A list with that name already exists')
    return {'id': str(item.id), 'name': name}

@router.delete('/{list_id}', status_code=204)
async def delete_list(list_id: UUID, user: CurrentUser, db: DB):
    li = await require_list(db, user.id, list_id)
    await db.delete(li)
    await db.commit()
    return Response(status_code=204)

@router.post('/{list_id}/items', status_code=201)
async def add_exercise(list_id: UUID, payload: ItemCreate, user: CurrentUser, db: DB):
    await require_list(db, user.id, list_id)
    logged = await db.scalar(
        select(WorkoutExercise.id).join(Workout, WorkoutExercise.workout_id == Workout.id)
        .where(Workout.user_id == user.id, WorkoutExercise.exercise_id == payload.exercise_id).limit(1)
    )
    if logged is None:
        raise HTTPException(404, 'Exercise not found in your workout history')
    db.add(PortfolioListItem(list_id=list_id, exercise_id=payload.exercise_id))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, 'Exercise is already in this list')
    return {'exercise_id': str(payload.exercise_id)}

@router.delete('/{list_id}/items/{exercise_id}', status_code=204)
async def remove_exercise(list_id: UUID, exercise_id: UUID, user: CurrentUser, db: DB):
    await require_list(db, user.id, list_id)
    item = await db.scalar(select(PortfolioListItem).where(
        PortfolioListItem.list_id == list_id, PortfolioListItem.exercise_id == exercise_id))
    if item is None:
        raise HTTPException(404, 'Exercise not in list')
    await db.delete(item)
    await db.commit()
    return Response(status_code=204)
