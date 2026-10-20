"""Validated requests and responses for the first training-planner milestone."""
from datetime import date
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field, model_validator


class PlannedExerciseInput(BaseModel):
    catalog_id: str = Field(min_length=1, max_length=255)
    sets: int = Field(ge=1, le=15)
    reps_min: int = Field(ge=1, le=100)
    reps_max: int = Field(ge=1, le=100)
    rest_seconds: int = Field(default=120, ge=0, le=900)
    notes: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def check_rep_range(self):
        if self.reps_min > self.reps_max:
            raise ValueError("reps_min cannot exceed reps_max")
        return self


class PlannedWorkoutInput(BaseModel):
    week_number: int = Field(ge=1, le=52)
    day_number: int = Field(ge=1, le=7)
    title: str = Field(min_length=1, max_length=120)
    scheduled_date: date | None = None
    exercises: list[PlannedExerciseInput] = Field(min_length=1, max_length=20)


class TrainingPlanCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    goal: str = Field(min_length=5, max_length=1000)
    duration_weeks: int = Field(ge=1, le=52)
    days_per_week: int = Field(ge=1, le=7)
    experience: Literal["beginner", "intermediate", "advanced"]
    session_minutes: int = Field(ge=15, le=180)
    equipment: list[str] = Field(default_factory=list, max_length=30)
    workouts: list[PlannedWorkoutInput] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def check_schedule(self):
        if len(self.workouts) > self.duration_weeks * self.days_per_week:
            raise ValueError("Too many planned workouts for the chosen schedule")
        slots = set()
        for workout in self.workouts:
            if workout.week_number > self.duration_weeks or workout.day_number > self.days_per_week:
                raise ValueError("Workout slot exceeds the plan's schedule")
            slot = (workout.week_number, workout.day_number)
            if slot in slots:
                raise ValueError("Duplicate planned workout slot")
            slots.add(slot)
        return self


class PlanSummary(BaseModel):
    id: UUID
    name: str
    goal: str
    status: str
    duration_weeks: int
    days_per_week: int
    model_config = {"from_attributes": True}
