from typing import Annotated, Literal
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.current_user import get_current_user
from app.db.session import get_db
from app.models.fitness import User
from app.models.workout_templates import WorkoutTemplate, WorkoutTemplateExercise
from app.api.v1.exercises import load_exercises

router=APIRouter(prefix="/workout-templates",tags=["Workout Templates"])
class TemplateExerciseIn(BaseModel):
    catalog_id: str=Field(min_length=1,max_length=255)
    sets: int=Field(ge=1,le=15)
    reps_min: int=Field(ge=1,le=100)
    reps_max: int=Field(ge=1,le=100)
    rest_seconds: int=Field(default=120,ge=0,le=900)
    @model_validator(mode="after")
    def check_reps(self):
        if self.reps_min>self.reps_max:raise ValueError("Minimum reps must not exceed maximum reps")
        return self
class TemplateIn(BaseModel):
    name: str=Field(min_length=1,max_length=120)
    description: str=Field(default="",max_length=500)
    source: Literal["manual","ai"]="manual"
    exercises: list[TemplateExerciseIn]=Field(min_length=1,max_length=30)

def summary(t):
    return {"id":str(t.id),"name":t.name,"description":t.description,"source":t.source,"created_at":t.created_at.isoformat() if t.created_at else None}

@router.post("",status_code=201)
async def create_template(payload:TemplateIn,user:Annotated[User,Depends(get_current_user)],db:Annotated[AsyncSession,Depends(get_db)]):
    valid={e["id"] for e in load_exercises()}
    for item in payload.exercises:
        if item.catalog_id not in valid:raise HTTPException(422,detail=f"Unknown catalog exercise: {item.catalog_id}")
    t=WorkoutTemplate(user_id=user.id,name=payload.name.strip(),description=payload.description,source=payload.source)
    try:
        db.add(t);await db.flush()
        for n,item in enumerate(payload.exercises,start=1):
            db.add(WorkoutTemplateExercise(template_id=t.id,position=n,**item.model_dump()))
        await db.commit();await db.refresh(t)
    except Exception:
        await db.rollback();raise
    return summary(t)

@router.get("")
async def list_templates(user:Annotated[User,Depends(get_current_user)],db:Annotated[AsyncSession,Depends(get_db)],limit:int=Query(40,ge=1,le=100)):
    templates=(await db.execute(select(WorkoutTemplate).where(WorkoutTemplate.user_id==user.id).order_by(WorkoutTemplate.created_at.desc(),WorkoutTemplate.id.desc()).limit(limit))).scalars().all()
    return [summary(t) for t in templates]

@router.get("/{template_id}")
async def get_template(template_id:UUID,user:Annotated[User,Depends(get_current_user)],db:Annotated[AsyncSession,Depends(get_db)]):
    t=(await db.execute(select(WorkoutTemplate).where(WorkoutTemplate.id==template_id,WorkoutTemplate.user_id==user.id))).scalar_one_or_none()
    if not t:raise HTTPException(404,detail="Workout template not found")
    rows=(await db.execute(select(WorkoutTemplateExercise).where(WorkoutTemplateExercise.template_id==t.id).order_by(WorkoutTemplateExercise.position))).scalars().all()
    catalog={e["id"]:e["name"] for e in load_exercises()}
    return {**summary(t),"exercises":[{"catalog_id":e.catalog_id,"name":catalog.get(e.catalog_id,e.catalog_id),"sets":e.sets,"reps_min":e.reps_min,"reps_max":e.reps_max,"rest_seconds":e.rest_seconds} for e in rows]}

@router.delete("/{template_id}",status_code=204)
async def remove_template(template_id:UUID,user:Annotated[User,Depends(get_current_user)],db:Annotated[AsyncSession,Depends(get_db)]):
    result=await db.execute(delete(WorkoutTemplate).where(WorkoutTemplate.id==template_id,WorkoutTemplate.user_id==user.id).returning(WorkoutTemplate.id))
    if result.scalar_one_or_none() is None:raise HTTPException(404,detail="Workout template not found")
    await db.commit()
