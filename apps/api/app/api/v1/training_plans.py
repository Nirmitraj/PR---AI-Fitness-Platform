"""Authenticated draft CRUD foundation for PR's workout planning agent."""
from typing import Annotated
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import User
from app.models.training_plans import TrainingPlan, PlannedWorkout, PlannedExercise
from app.schemas.training_plans import TrainingPlanCreate, PlanSummary
from app.api.v1.exercises import load_exercises
from app.services.planner_generator import PlannerRequest, generate_plan_preview
import httpx

router = APIRouter(prefix="/training-plans", tags=["Training Plans"])


@router.post("", response_model=PlanSummary, status_code=201)
async def create_draft(
    payload: TrainingPlanCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    catalog = {item["id"]: item for item in load_exercises()}
    for workout in payload.workouts:
        for exercise in workout.exercises:
            if exercise.catalog_id not in catalog:
                raise HTTPException(status_code=422, detail=f"Unknown catalog exercise: {exercise.catalog_id}")
    plan = TrainingPlan(
        user_id=user.id, name=payload.name, goal=payload.goal,
        duration_weeks=payload.duration_weeks, days_per_week=payload.days_per_week,
        preferences={
            "experience": payload.experience,
            "session_minutes": payload.session_minutes,
            "equipment": payload.equipment,
        },
    )
    try:
        db.add(plan)
        await db.flush()
        for item in payload.workouts:
            workout = PlannedWorkout(
                plan_id=plan.id, week_number=item.week_number,
                day_number=item.day_number, title=item.title,
                scheduled_date=item.scheduled_date,
            )
            db.add(workout)
            await db.flush()
            for position, exercise in enumerate(item.exercises, start=1):
                db.add(PlannedExercise(
                    planned_workout_id=workout.id, catalog_id=exercise.catalog_id,
                    position=position, sets=exercise.sets,
                    reps_min=exercise.reps_min, reps_max=exercise.reps_max,
                    rest_seconds=exercise.rest_seconds, notes=exercise.notes,
                ))
        await db.commit()
        await db.refresh(plan)
    except Exception:
        await db.rollback()
        raise
    return plan


@router.get("", response_model=list[PlanSummary])
async def list_plans(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=20, ge=1, le=50),
):
    return (await db.execute(
        select(TrainingPlan).where(TrainingPlan.user_id == user.id)
        .order_by(TrainingPlan.created_at.desc(), TrainingPlan.id.desc()).limit(limit)
    )).scalars().all()


@router.get("/{plan_id}")
async def get_plan(
    plan_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    plan = (await db.execute(
        select(TrainingPlan).where(TrainingPlan.id == plan_id, TrainingPlan.user_id == user.id)
    )).scalar_one_or_none()
    if not plan:
        raise HTTPException(status_code=404, detail="Training plan not found")
    workouts = (await db.execute(
        select(PlannedWorkout).where(PlannedWorkout.plan_id == plan_id)
        .order_by(PlannedWorkout.week_number, PlannedWorkout.day_number)
    )).scalars().all()
    exercise_rows = (await db.execute(
        select(PlannedExercise).where(PlannedExercise.planned_workout_id.in_([w.id for w in workouts]))
        .order_by(PlannedExercise.position)
    )).scalars().all() if workouts else []
    exercise_by_workout = {}
    for exercise in exercise_rows:
        exercise_by_workout.setdefault(exercise.planned_workout_id, []).append({
            "id": str(exercise.id), "catalog_id": exercise.catalog_id,
            "position": exercise.position, "sets": exercise.sets,
            "reps_min": exercise.reps_min, "reps_max": exercise.reps_max,
            "rest_seconds": exercise.rest_seconds, "notes": exercise.notes,
        })
    return {
        "id": str(plan.id), "name": plan.name, "goal": plan.goal,
        "status": plan.status, "duration_weeks": plan.duration_weeks,
        "days_per_week": plan.days_per_week, "preferences": plan.preferences,
        "workouts": [
            {"id": str(w.id), "week_number": w.week_number,
             "day_number": w.day_number, "title": w.title,
             "scheduled_date": w.scheduled_date.isoformat() if w.scheduled_date else None,
             "status": w.status,
             "completed_workout_id": str(w.completed_workout_id) if w.completed_workout_id else None,
             "exercises": exercise_by_workout.get(w.id, [])}
            for w in workouts
        ],
    }

@router.post("/generate/preview")
async def generate_preview(
    payload: PlannerRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    try:
        return await generate_plan_preview(db, user, payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except (httpx.HTTPError, KeyError, TypeError) as exc:
        # Never expose provider response bodies, authentication headers, or tokens.
        raise HTTPException(status_code=502, detail="Planning model unavailable or returned an invalid response") from exc

@router.delete("/{plan_id}", status_code=204)
async def delete_training_plan(plan_id: UUID, user: Annotated[User, Depends(get_current_user)], db: Annotated[AsyncSession, Depends(get_db)]):
    plan = (await db.execute(select(TrainingPlan).where(TrainingPlan.id == plan_id, TrainingPlan.user_id == user.id))).scalar_one_or_none()
    if not plan:
        raise HTTPException(404, detail="Training plan not found")
    # Child relationships are database-cascaded only if declared; explicit child cleanup is safe for either schema.
    workout_ids = (await db.execute(select(PlannedWorkout.id).where(PlannedWorkout.plan_id == plan_id))).scalars().all()
    if workout_ids:
        await db.execute(delete(PlannedExercise).where(PlannedExercise.planned_workout_id.in_(workout_ids)))
        await db.execute(delete(PlannedWorkout).where(PlannedWorkout.plan_id == plan_id))
    await db.delete(plan)
    await db.commit()