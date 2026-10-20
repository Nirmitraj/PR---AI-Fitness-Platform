
import httpx

from fastapi import HTTPException

from app.core.config import settings


def normalize_exercise(item: dict) -> dict:
    """Normalize ExerciseDB's exercise response."""

    return {
        "id": item.get("id", ""),
        "name": item.get("name", "Unknown exercise"),
        "bodyPart": item.get("bodyPart", ""),
        "equipment": item.get("equipment", ""),
        "target": item.get("target", ""),
        "secondaryMuscles": item.get(
            "secondaryMuscles", []
        ),
        "instructions": item.get("instructions", []),
        "description": item.get("description", ""),
        "difficulty": item.get("difficulty", ""),
        "category": item.get("category", ""),
        "gifUrl": item.get("gifUrl") or None,
    }


class ExerciseDBClient:
    def __init__(self):
        self.base_url = (
            settings.EXERCISEDB_BASE_URL.rstrip("/")
        )

        self.headers = {
            "X-RapidAPI-Key": settings.EXERCISEDB_API_KEY,
            "X-RapidAPI-Host": "exercisedb.p.rapidapi.com",
        }

    async def request(
        self,
        path: str,
        params: dict | None = None,
    ):
        if not settings.EXERCISEDB_API_KEY:
            raise HTTPException(
                status_code=503,
                detail="ExerciseDB API key not configured",
            )

        try:
            async with httpx.AsyncClient(
                base_url=self.base_url,
                headers=self.headers,
                timeout=15.0,
            ) as client:
                response = await client.get(
                    path,
                    params=params,
                )

                response.raise_for_status()
                return response.json()

        except httpx.HTTPStatusError as exc:
            status = exc.response.status_code

            if status == 404:
                raise HTTPException(
                    status_code=404,
                    detail="Exercise not found",
                ) from exc

            if status == 429:
                raise HTTPException(
                    status_code=429,
                    detail="ExerciseDB rate limit reached",
                ) from exc

            raise HTTPException(
                status_code=502,
                detail=f"ExerciseDB returned HTTP {status}",
            ) from exc

        except (
            httpx.RequestError,
            ValueError,
        ) as exc:
            raise HTTPException(
                status_code=502,
                detail="ExerciseDB unavailable",
            ) from exc


    async def get_exercises(
        self,
        limit: int = 20,
        offset: int = 0,
    ):
        data = await self.request(
            "/exercises",
            {"limit": limit, "offset": offset},
        )

        return [normalize_exercise(item) for item in data]

    async def search_exercises(
        self,
        name: str,
        limit: int = 20,
    ):
        data = await self.request(
            f"/exercises/name/{name}",
            {"limit": limit},
        )

        return [normalize_exercise(item) for item in data]

    async def get_exercise(self, exercise_id: str):
        data = await self.request(
            f"/exercises/exercise/{exercise_id}"
        )

        return normalize_exercise(data)

    async def get_by_body_part(
        self,
        body_part: str,
        limit: int = 20,
    ):
        data = await self.request(
            f"/exercises/bodyPart/{body_part}",
            {"limit": limit},
        )

        return [normalize_exercise(item) for item in data]



exercisedb = ExerciseDBClient()
