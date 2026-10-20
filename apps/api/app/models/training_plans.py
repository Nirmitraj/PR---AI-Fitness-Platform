"""User-owned training plan drafts and their scheduled sessions."""
import uuid
from datetime import date, datetime
from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Integer, JSON, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base


class TrainingPlan(Base):
    __tablename__ = "training_plans"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    goal: Mapped[str] = mapped_column(String(1000), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft", server_default="draft")
    duration_weeks: Mapped[int] = mapped_column(Integer, nullable=False)
    days_per_week: Mapped[int] = mapped_column(Integer, nullable=False)
    preferences: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now())
    __table_args__ = (
        CheckConstraint("duration_weeks BETWEEN 1 AND 52", name="ck_training_plans_duration"),
        CheckConstraint("days_per_week BETWEEN 1 AND 7", name="ck_training_plans_days"),
        CheckConstraint("status IN ('draft','active','completed','archived')", name="ck_training_plans_status"),
    )


class PlannedWorkout(Base):
    __tablename__ = "planned_workouts"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    plan_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("training_plans.id", ondelete="CASCADE"), nullable=False, index=True)
    week_number: Mapped[int] = mapped_column(Integer, nullable=False)
    day_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    scheduled_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="planned", server_default="planned")
    completed_workout_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("workouts.id", ondelete="SET NULL"), nullable=True)
    __table_args__ = (
        UniqueConstraint("plan_id", "week_number", "day_number", name="uq_planned_workout_slot"),
        CheckConstraint("week_number BETWEEN 1 AND 52", name="ck_planned_workout_week"),
        CheckConstraint("day_number BETWEEN 1 AND 7", name="ck_planned_workout_day"),
        CheckConstraint("status IN ('planned','completed','skipped')", name="ck_planned_workout_status"),
    )


class PlannedExercise(Base):
    __tablename__ = "planned_exercises"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    planned_workout_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("planned_workouts.id", ondelete="CASCADE"), nullable=False, index=True)
    catalog_id: Mapped[str] = mapped_column(String(255), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    sets: Mapped[int] = mapped_column(Integer, nullable=False)
    reps_min: Mapped[int] = mapped_column(Integer, nullable=False)
    reps_max: Mapped[int] = mapped_column(Integer, nullable=False)
    rest_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=120)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    __table_args__ = (
        UniqueConstraint("planned_workout_id", "position", name="uq_planned_exercise_position"),
        CheckConstraint("position BETWEEN 1 AND 40", name="ck_planned_exercise_position"),
        CheckConstraint("sets BETWEEN 1 AND 15", name="ck_planned_exercise_sets"),
        CheckConstraint("reps_min BETWEEN 1 AND 100", name="ck_planned_exercise_reps_min"),
        CheckConstraint("reps_max BETWEEN 1 AND 100 AND reps_max >= reps_min", name="ck_planned_exercise_reps_max"),
        CheckConstraint("rest_seconds BETWEEN 0 AND 900", name="ck_planned_exercise_rest"),
    )
