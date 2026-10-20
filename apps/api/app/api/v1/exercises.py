
import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, HTTPException, Query

router = APIRouter(
    prefix="/exercises",
    tags=["Exercises"],
)

DATA_FILE = (
    Path(__file__).resolve().parents[3]
    / "data"
    / "exercises.json"
)


@lru_cache(maxsize=1)
def load_exercises():
    with DATA_FILE.open(encoding="utf-8") as file:
        return json.load(file)


@router.get("/filters")
def get_filter_options():
    exercises = load_exercises()

    muscles = set()
    equipment = set()
    levels = set()
    categories = set()

    for exercise in exercises:
        muscles.update(exercise.get("primaryMuscles") or [])

        if exercise.get("equipment"):
            equipment.add(exercise["equipment"])

        if exercise.get("level"):
            levels.add(exercise["level"])

        if exercise.get("category"):
            categories.add(exercise["category"])

    return {
        "muscles": sorted(muscles),
        "equipment": sorted(equipment),
        "levels": sorted(levels),
        "categories": sorted(categories),
    }


@router.get("")
def list_exercises(
    search: str = Query("", max_length=100),
    muscle: str = Query("", max_length=80),
    equipment: str = Query("", max_length=80),
    level: str = Query("", max_length=50),
    category: str = Query("", max_length=80),
    limit: int = Query(24, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    exercises = load_exercises()

    if search.strip():
        query = search.strip().casefold()
        exercises = [
            e for e in exercises
            if query in e["name"].casefold()
        ]

    if muscle:
        exercises = [
            e for e in exercises
            if muscle.casefold() in [
                m.casefold()
                for m in (e.get("primaryMuscles") or [])
            ]
        ]

    if equipment:
        exercises = [
            e for e in exercises
            if (e.get("equipment") or "").casefold()
            == equipment.casefold()
        ]

    if level:
        exercises = [
            e for e in exercises
            if (e.get("level") or "").casefold()
            == level.casefold()
        ]

    if category:
        exercises = [
            e for e in exercises
            if (e.get("category") or "").casefold()
            == category.casefold()
        ]

    return {
        "total": len(exercises),
        "limit": limit,
        "offset": offset,
        "exercises": exercises[offset:offset + limit],
    }


@router.get("/{exercise_id}")
def get_exercise(exercise_id: str):
    for exercise in load_exercises():
        if exercise["id"] == exercise_id:
            return exercise

    raise HTTPException(
        status_code=404,
        detail="Exercise not found",
    )
