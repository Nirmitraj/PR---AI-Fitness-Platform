from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.analytics import router as analytics_router
from app.api.v1.exercises import router as exercises_router
from app.api.v1.users import router as users_router
from app.api.v1.workouts import router as workouts_router
from app.api.v1.analytics_dashboard import (
    router as analytics_dashboard_router,
)
from app.api.v1.workout_insights import (
    router as workout_insights_router,
)
from app.api.v1.exercise_analytics import (
    router as exercise_analytics_router,
)
from app.api.v1.portfolio_chart import (
    router as portfolio_chart_router,
)
from app.api.v1.portfolio_lists import (
    router as portfolio_lists_router,
)
from app.api.v1.exercise_portfolio import (
    router as exercise_portfolio_router,
)
from app.api.v1.perry import router as perry_router
from app.api.v1.training_plans import router as training_plans_router
from app.api.v1.workout_templates import router as workout_templates_router


app = FastAPI(
    title="PR Fitness API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)

app.include_router(analytics_router, prefix="/api/v1")
app.include_router(exercises_router, prefix="/api/v1")
app.include_router(users_router, prefix="/api/v1")
app.include_router(workouts_router, prefix="/api/v1")
app.include_router(analytics_dashboard_router, prefix="/api/v1")
app.include_router(workout_insights_router, prefix="/api/v1")
app.include_router(exercise_analytics_router, prefix="/api/v1")
app.include_router(portfolio_chart_router, prefix="/api/v1")
app.include_router(portfolio_lists_router, prefix="/api/v1")
app.include_router(exercise_portfolio_router, prefix="/api/v1")
app.include_router(training_plans_router, prefix="/api/v1")
app.include_router(workout_templates_router, prefix="/api/v1")

# Perry Fitness Intelligence
app.include_router(perry_router, prefix="/api/v1")


@app.get("/api/v1/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "PR Fitness API",
    }