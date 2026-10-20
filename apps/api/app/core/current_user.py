
from typing import Annotated

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_identity
from app.models.fitness import User

# Adjust this import if your existing
# AsyncSession dependency has a different path.
from app.db.session import get_db


async def get_current_user(
    clerk_id: Annotated[
        str,
        Depends(get_current_identity),
    ],
    db: Annotated[
        AsyncSession,
        Depends(get_db),
    ],
) -> User:
    # Insert a user only if this Clerk identity
    # does not already exist.

    statement = (
        insert(User)
        .values(
            clerk_user_id=clerk_id,
            email=None,
        )
        .on_conflict_do_nothing(
            index_elements=[User.clerk_user_id],
        )
    )


    await db.execute(statement)
    await db.commit()

    result = await db.execute(
        select(User).where(
            User.clerk_user_id == clerk_id
        )
    )

    user = result.scalar_one_or_none()

    if user is None:
        raise HTTPException(
            status_code=500,
            detail="Unable to resolve user account",
        )

    return user
