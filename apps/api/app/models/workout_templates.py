import uuid
from datetime import datetime
from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base

class WorkoutTemplate(Base):
    __tablename__ = "workout_templates"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="manual")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    __table_args__=(CheckConstraint("source IN ('manual','ai')",name="ck_workout_templates_source"),)

class WorkoutTemplateExercise(Base):
    __tablename__ = "workout_template_exercises"
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    template_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workout_templates.id",ondelete="CASCADE"),nullable=False,index=True)
    catalog_id: Mapped[str] = mapped_column(String(255),nullable=False)
    position: Mapped[int] = mapped_column(Integer,nullable=False)
    sets: Mapped[int] = mapped_column(Integer,nullable=False)
    reps_min: Mapped[int] = mapped_column(Integer,nullable=False)
    reps_max: Mapped[int] = mapped_column(Integer,nullable=False)
    rest_seconds: Mapped[int] = mapped_column(Integer,nullable=False,default=120)
    __table_args__=(
        UniqueConstraint("template_id","position",name="uq_workout_template_exercise_position"),
        CheckConstraint("sets BETWEEN 1 AND 15",name="ck_workout_template_exercise_sets"),
        CheckConstraint("reps_min BETWEEN 1 AND 100 AND reps_max BETWEEN reps_min AND 100",name="ck_workout_template_exercise_reps"),
        CheckConstraint("rest_seconds BETWEEN 0 AND 900",name="ck_workout_template_exercise_rest"),
    )
