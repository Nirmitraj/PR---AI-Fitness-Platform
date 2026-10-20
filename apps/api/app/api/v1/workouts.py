
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select, delete
from sqlalchemy.exc import IntegrityError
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
from app.api.v1.exercises import load_exercises

router = APIRouter(
    prefix="/workouts",
    tags=["Workouts"],
)


class SetInput(BaseModel):
    reps: int = Field(ge=1, le=1000)
    weight_kg: Decimal = Field(ge=0, le=10000)


class WorkoutExerciseInput(BaseModel):
    catalog_id: str = Field(min_length=1, max_length=255)
    sets: list[SetInput] = Field(min_length=1, max_length=30)


class WorkoutCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    exercises: list[WorkoutExerciseInput] = Field(
        min_length=1,
        max_length=40,
    )


def lookup_catalog_exercise(catalog_id: str):
    return next(
        (
            e for e in load_exercises()
            if e["id"] == catalog_id
        ),
        None,
    )


@router.post("", status_code=201)
async def create_workout(
    payload: WorkoutCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    # Validate the entire catalog selection before writing.
    catalog = []

    for item in payload.exercises:
        exercise = lookup_catalog_exercise(item.catalog_id)

        if exercise is None:
            raise HTTPException(
                status_code=422,
                detail=f"Unknown exercise: {item.catalog_id}",
            )

        catalog.append(exercise)

    workout = Workout(
        user_id=user.id,
        name=payload.name.strip(),
        performed_at=datetime.now(timezone.utc),
    )

    try:
        db.add(workout)
        await db.flush()

        for position, (item, source) in enumerate(
            zip(payload.exercises, catalog),
            start=1,
        ):
            result = await db.execute(
                select(Exercise).where(
                    Exercise.catalog_id == item.catalog_id
                )
            )

            exercise = result.scalar_one_or_none()

            if exercise is None:
                exercise = Exercise(
                    catalog_id=item.catalog_id,
                    name=source["name"],
                    muscle_group=(
                        (source.get("primaryMuscles") or [
                            "other"
                        ])[0]
                    ),
                )

                db.add(exercise)
                await db.flush()

            workout_exercise = WorkoutExercise(
                workout_id=workout.id,
                exercise_id=exercise.id,
                position=position,
            )

            db.add(workout_exercise)
            await db.flush()

            for set_number, workout_set in enumerate(
                item.sets,
                start=1,
            ):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=workout_exercise.id,
                        set_number=set_number,
                        reps=workout_set.reps,
                        weight_kg=workout_set.weight_kg,
                    )
                )

        await db.commit()

    except IntegrityError as exc:
        await db.rollback()

        # An existing exercise may have the same name
        # but no catalog_id, or a concurrent request
        # may have inserted the catalog exercise.
        raise HTTPException(
            status_code=409,
            detail=(
                "Exercise catalog conflict. "
                "Check the existing exercise mapping."
            ),
        ) from exc

    except Exception:
        await db.rollback()
        raise

    return {
        "id": str(workout.id),
        "name": workout.name,
        "exercise_count": len(payload.exercises),
        "status": "saved",
    }


@router.get("")
async def list_workouts(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    result = await db.execute(
        select(Workout)
        .where(Workout.user_id == user.id)
        .order_by(
            Workout.performed_at.desc(),
            Workout.id.desc(),
        )
        .limit(50)
    )

    workouts = result.scalars().all()

    return {
        "workouts": [
            {
                "id": str(workout.id),
                "name": workout.name,
                "performed_at": workout.performed_at,
            }
            for workout in workouts
        ]
    }


@router.put("/{workout_id}")
async def update_workout(
    workout_id: UUID,
    payload: WorkoutCreate,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    workout = (
        await db.execute(
            select(Workout)
            .where(
                Workout.id == workout_id,
                Workout.user_id == user.id,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()

    if workout is None:
        raise HTTPException(
            status_code=404,
            detail="Workout not found",
        )

    # Validate all exercise IDs before changing records.
    catalog = []

    for item in payload.exercises:
        source = lookup_catalog_exercise(item.catalog_id)

        if source is None:
            raise HTTPException(
                status_code=422,
                detail=f"Unknown exercise: {item.catalog_id}",
            )

        catalog.append(source)

    if not payload.name.strip():
        raise HTTPException(
            status_code=422,
            detail="Workout name cannot be blank",
        )

    try:
        workout.name = payload.name.strip()

        # Identify existing workout-exercise rows.
        result = await db.execute(
            select(WorkoutExercise.id).where(
                WorkoutExercise.workout_id == workout.id
            )
        )

        old_ids = result.scalars().all()

        # Delete child sets before their parent rows.
        if old_ids:
            await db.execute(
                delete(WorkoutSet).where(
                    WorkoutSet.workout_exercise_id.in_(
                        old_ids
                    )
                )
            )

        await db.execute(
            delete(WorkoutExercise).where(
                WorkoutExercise.workout_id == workout.id
            )
        )

        # Recreate the exercise list using the edited values.
        for position, (item, source) in enumerate(
            zip(payload.exercises, catalog),
            start=1,
        ):
            result = await db.execute(
                select(Exercise).where(
                    Exercise.catalog_id == item.catalog_id
                )
            )

            exercise = result.scalar_one_or_none()

            if exercise is None:
                exercise = Exercise(
                    catalog_id=item.catalog_id,
                    name=source["name"],
                    muscle_group=(
                        (source.get("primaryMuscles") or [
                            "other"
                        ])[0]
                    ),
                )

                db.add(exercise)
                await db.flush()

            workout_exercise = WorkoutExercise(
                workout_id=workout.id,
                exercise_id=exercise.id,
                position=position,
            )

            db.add(workout_exercise)
            await db.flush()

            for number, workout_set in enumerate(
                item.sets,
                start=1,
            ):
                db.add(
                    WorkoutSet(
                        workout_exercise_id=workout_exercise.id,
                        set_number=number,
                        reps=workout_set.reps,
                        weight_kg=workout_set.weight_kg,
                    )
                )

        await db.commit()

    except IntegrityError as exc:
        await db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Exercise catalog conflict",
        ) from exc

    except Exception:
        await db.rollback()
        raise

    return {
        "id": str(workout.id),
        "name": workout.name,
        "status": "updated",
    }


@router.delete("/{workout_id}", status_code=204)
async def delete_workout(
    workout_id: UUID,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    workout = (
        await db.execute(
            select(Workout)
            .where(
                Workout.id == workout_id,
                Workout.user_id == user.id,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()

    if workout is None:
        raise HTTPException(
            status_code=404,
            detail="Workout not found",
        )

    try:
        result = await db.execute(
            select(WorkoutExercise.id).where(
                WorkoutExercise.workout_id == workout.id
            )
        )

        exercise_ids = result.scalars().all()

        if exercise_ids:
            await db.execute(
                delete(WorkoutSet).where(
                    WorkoutSet.workout_exercise_id.in_(
                        exercise_ids
                    )
                )
            )

        await db.execute(
            delete(WorkoutExercise).where(
                WorkoutExercise.workout_id == workout.id
            )
        )

        await db.delete(workout)
        await db.commit()

    except Exception:
        await db.rollback()
        raise

