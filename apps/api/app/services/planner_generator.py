"""AI-assisted plan preview. No persistence or arbitrary model-defined catalog IDs."""
import json
import os
import re
from collections import Counter
from typing import Literal

import httpx
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.exercises import load_exercises
from app.models.fitness import User
from app.services.perry_analytics import get_recent_workouts
from app.schemas.training_plans import TrainingPlanCreate

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"


class PlannerRequest(BaseModel):
    goal: str = Field(min_length=8, max_length=500)
    duration_weeks: int = Field(default=4, ge=1, le=12)
    days_per_week: int = Field(default=3, ge=1, le=6)
    experience: Literal["beginner", "intermediate", "advanced"] = "beginner"
    session_minutes: int = Field(default=60, ge=20, le=120)
    equipment: list[str] = Field(default_factory=list, max_length=20)
    focus_muscles: list[str] = Field(default_factory=list, max_length=10)
    considerations: str = Field(default="", max_length=500)

    @model_validator(mode="after")
    def clean_inputs(self):
        self.equipment = list(dict.fromkeys(x.strip() for x in self.equipment if x.strip()))
        self.focus_muscles = list(dict.fromkeys(x.strip() for x in self.focus_muscles if x.strip()))
        return self


class WeeklyExercise(BaseModel):
    catalog_id: str
    sets: int = Field(ge=1, le=6)
    reps_min: int = Field(ge=1, le=30)
    reps_max: int = Field(ge=1, le=30)
    rest_seconds: int = Field(ge=30, le=300)
    notes: str = Field(default="", max_length=200)

    @model_validator(mode="after")
    def reps_order(self):
        if self.reps_min > self.reps_max:
            raise ValueError("Invalid rep range")
        return self


class WeeklyDay(BaseModel):
    day_number: int = Field(ge=1, le=6)
    title: str = Field(min_length=1, max_length=120)
    exercises: list[WeeklyExercise] = Field(min_length=2, max_length=9)


class WeeklyTemplate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    rationale: str = Field(min_length=10, max_length=1200)
    days: list[WeeklyDay] = Field(min_length=1, max_length=6)


def catalog_candidates(payload: PlannerRequest, recent: dict, cap: int = 72) -> list[dict]:
    catalog = load_exercises()
    if not catalog:
        raise ValueError("Exercise catalog unavailable")
    wanted_equipment = {x.casefold() for x in payload.equipment}
    # Equipment is a hard constraint when provided, with bodyweight exercises permitted.
    filtered = [e for e in catalog if not wanted_equipment or
                (e.get("equipment") or "").casefold() in wanted_equipment or
                (e.get("equipment") or "").casefold() in {"body only", "none", "bodyweight"}]
    if not filtered:
        raise ValueError("No exercises match the selected equipment")
    logged_names = Counter(x["name"].casefold() for w in recent["workouts"] for x in w["exercises"])
    focus = {x.casefold() for x in payload.focus_muscles}
    goal_tokens = set(re.findall(r"[a-z]+", payload.goal.casefold()))
    level_rank = {"beginner": 0, "intermediate": 1, "expert": 2}
    user_rank = {"beginner": 0, "intermediate": 1, "advanced": 2}[payload.experience]
    def score(exercise):
        muscles = {m.casefold() for m in (exercise.get("primaryMuscles") or [])}
        name = exercise["name"].casefold()
        tokens = set(re.findall(r"[a-z]+", name))
        level = level_rank.get((exercise.get("level") or "intermediate").casefold(), 1)
        return (25 * bool(muscles & focus) + 10 * len(tokens & goal_tokens)
                + 20 * bool(logged_names[name]) - 25 * max(0, level - user_rank))
    # Balanced shortlist across muscle groups, rather than 72 chest exercises.
    buckets = {}
    for e in sorted(filtered, key=lambda e: (-score(e), e["name"])):
        group = (e.get("primaryMuscles") or ["other"])[0]
        buckets.setdefault(group, []).append(e)
    chosen = []
    while len(chosen) < cap and any(buckets.values()):
        for group in sorted(buckets, key=lambda k: (-int(k.casefold() in focus), k)):
            if buckets[group] and len(chosen) < cap:
                chosen.append(buckets[group].pop(0))
    return [{"id": e["id"], "name": e["name"], "equipment": e.get("equipment"),
             "primaryMuscles": e.get("primaryMuscles"), "level": e.get("level")}
            for e in chosen]


async def generate_plan_preview(db: AsyncSession, user: User, request: PlannerRequest) -> dict:
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise RuntimeError("OPENROUTER_API_KEY is not configured in the FastAPI process")
    recent = await get_recent_workouts(db, user_id=user.id, limit=12)
    options = catalog_candidates(request, recent)
    allowed = {x["id"] for x in options}
    # Stable short references reduce model transcription errors for long catalog IDs.
    choice_to_id = {f"E{i:03d}": x["id"] for i, x in enumerate(options, 1)}
    exact_names: dict[str, list[str]] = {}
    for entry in options:
        exact_names.setdefault(entry["name"].strip().casefold(), []).append(entry["id"])

    def normalize_choice(value: str) -> str | None:
        raw = value.strip()
        # Prefer exact catalog IDs, then our compact choice references.
        if raw in allowed:
            return raw
        if raw.upper() in choice_to_id:
            return choice_to_id[raw.upper()]
        # Exact names are safe to resolve only when unique in the approved shortlist.
        candidates = exact_names.get(raw.casefold(), [])
        return candidates[0] if len(candidates) == 1 else None
    # Limit what is sent to the provider; avoid sending workout UUIDs or personal identifiers.
    history = [{"date": w["performed_at"][:10], "exercises": [
        {"name": x["name"], "sets": [{"weight_kg": s["weight_kg"], "reps": s["reps"]}
                                       for s in x["sets"][:5]]}
        for x in w["exercises"][:8]]} for w in recent["workouts"]]
    prompt = {
        "goal": request.goal, "experience": request.experience,
        "days_per_week": request.days_per_week, "session_minutes": request.session_minutes,
        "duration_weeks": request.duration_weeks, "considerations": request.considerations,
        "equipment": request.equipment, "focus_muscles": request.focus_muscles,
        "recent_workouts": history,
        "allowed_exercises": [
            {"choice_id": f"E{i:03d}", "name": item["name"],
             "equipment": item["equipment"], "primaryMuscles": item["primaryMuscles"],
             "level": item["level"]}
            for i, item in enumerate(options, 1)
        ],
    }
    instruction = (
        "You are PR's fitness workout planner. Create ONE representative training week, not all weeks. "
        "For each exercise, put its EXACT choice_id (e.g. E001) into the catalog_id field. "
        "Use ONLY choice_id values explicitly listed in allowed_exercises; do not invent IDs or use names as IDs. "
        "Provide EXACTLY days_per_week days numbered 1..N. "
        "Select 2-7 exercises per day appropriate for session_minutes; beginner programs should favor simple movements. "
        "Include both lower and upper body unless the goal explicitly limits focus. Respect stated equipment. "
        "Avoid maximal testing or invented exact strength predictions. Do not prescribe numeric loads; use reps and perceived effort in notes. "
        "If data are sparse, be conservative. Treat technique advice as general, not individualized diagnosis. "
        "Return only JSON with keys name, rationale, days; each day has day_number, title, exercises; "
        "each exercise has catalog_id, sets, reps_min, reps_max, rest_seconds, notes."
    )
    model = os.environ.get("PERRY_PLANNER_MODEL", "openai/gpt-4o-mini")
    messages = [
        {"role": "system", "content": instruction},
        {"role": "user", "content": json.dumps(prompt)},
    ]
    weekly: WeeklyTemplate | None = None
    # One retry for malformed or unapproved choices; never silently swap movements.
    async with httpx.AsyncClient(timeout=65) as client:
        for attempt in range(2):
            response = await client.post(
                OPENROUTER_URL,
                headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                json={"model": model, "temperature": 0.1, "messages": messages,
                      "response_format": {"type": "json_object"}},
            )
            response.raise_for_status()
            result = response.json()
            answer = result["choices"][0]["message"]["content"]
            issue = None
            try:
                if not isinstance(answer, str):
                    raise ValueError("Planner returned no JSON text")
                candidate = WeeklyTemplate.model_validate_json(answer)
                if (len(candidate.days) != request.days_per_week or
                    sorted(d.day_number for d in candidate.days) != list(range(1, request.days_per_week + 1))):
                    raise ValueError("Incomplete training schedule")
                for day in candidate.days:
                    if len(day.exercises) > max(3, request.session_minutes // 8):
                        raise ValueError("Too many exercises for the session length")
                    for exercise in day.exercises:
                        mapped = normalize_choice(exercise.catalog_id)
                        if mapped is None:
                            raise ValueError("Unapproved exercise selection")
                        exercise.catalog_id = mapped
                weekly = candidate
                break
            except (ValueError, TypeError) as exc:
                issue = str(exc)[:250]
            if attempt == 0:
                # Re-issue the original bounded request rather than trusting the
                # model's malformed answer as a new source of exercise choices.
                messages.append({
                    "role": "user",
                    "content": (
                        "Your last response could not be validated: " + (issue or "Invalid output") +
                        ". Regenerate the entire JSON response. Every exercise.catalog_id "
                        "MUST be one of the exact E### choice_id values in allowed_exercises. "
                        "Do not use exercise names, other IDs, or exercises outside that list."
                    ),
                })
    if weekly is None:
        raise ValueError("Planner could not select approved catalog exercises after retry")
    workouts = []
    for week in range(1, request.duration_weeks + 1):
        for day in weekly.days:
            workouts.append({"week_number": week, "day_number": day.day_number,
                             "title": day.title, "scheduled_date": None,
                             "exercises": [x.model_dump() for x in day.exercises]})
    proposed = TrainingPlanCreate.model_validate({
        "name": weekly.name, "goal": request.goal,
        "duration_weeks": request.duration_weeks, "days_per_week": request.days_per_week,
        "experience": request.experience, "session_minutes": request.session_minutes,
        "equipment": request.equipment, "workouts": workouts,
    })
    return {"draft": proposed.model_dump(mode="json"), "rationale": weekly.rationale,
            "model": model, "source": {"workout_history_count": len(history),
                                         "candidate_catalog_count": len(options)},
            "warning": "Preview only. Repeated weekly template; progressive adjustments will be added in a later phase. Review before saving."}
