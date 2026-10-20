
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
    CheckConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

clerk_user_id: Mapped[str | None] = mapped_column(
    String(255),
    unique=True,
    index=True,
    nullable=True,
)

def new_id():
    return uuid.uuid4()



class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=new_id,
    )

    email: Mapped[str | None] = mapped_column(
        String(255),
        unique=True,
        nullable=True,
    )

    clerk_user_id: Mapped[str | None] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=True,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )

    weight_unit: Mapped[str] = mapped_column(
        String(3),
        nullable=False,
        server_default="kg",
    )




class Exercise(Base):
    __tablename__ = "exercises"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=new_id,
    )
    name: Mapped[str] = mapped_column(
        String(150), nullable=False, unique=True
    )
    muscle_group: Mapped[str] = mapped_column(
        String(80), nullable=False
    )
    catalog_id: Mapped[str | None] = mapped_column(
    String(255),
    unique=True,
    index=True,
    nullable=True,
)


class Workout(Base):
    __tablename__ = "workouts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=new_id,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(
        String(150), nullable=False
    )
    performed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )


class WorkoutExercise(Base):
    __tablename__ = "workout_exercises"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=new_id,
    )
    workout_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("workouts.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    exercise_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("exercises.id"), nullable=False
    )
    position: Mapped[int] = mapped_column(
        Integer, nullable=False
    )

    __table_args__ = (
        UniqueConstraint("workout_id", "position"),
        CheckConstraint("position >= 0"),
    )


class WorkoutSet(Base):
    __tablename__ = "workout_sets"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=new_id,
    )
    workout_exercise_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey(
            "workout_exercises.id",
            ondelete="CASCADE",
        ),
        nullable=False,
        index=True,
    )
    set_number: Mapped[int] = mapped_column(
        Integer, nullable=False
    )
    reps: Mapped[int] = mapped_column(
        Integer, nullable=False
    )
    weight_kg: Mapped[Decimal] = mapped_column(
        Numeric(10, 3), nullable=False
    )

    __table_args__ = (
        UniqueConstraint(
            "workout_exercise_id", "set_number"
        ),
        CheckConstraint("set_number > 0"),
        CheckConstraint("reps > 0"),
        CheckConstraint("weight_kg >= 0"),
    )
