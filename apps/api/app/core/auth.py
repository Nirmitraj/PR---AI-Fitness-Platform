
from typing import Annotated

import jwt

from fastapi import Depends, HTTPException
from fastapi.security import (
    HTTPAuthorizationCredentials,
    HTTPBearer,
)
from jwt import PyJWKClient, PyJWTError

from app.core.config import settings


bearer_scheme = HTTPBearer(auto_error=False)

_jwks_client = None


def get_jwks_client():
    global _jwks_client

    if _jwks_client is None:
        if not settings.CLERK_JWKS_URL:
            raise HTTPException(
                status_code=503,
                detail="Authentication not configured",
            )

        _jwks_client = PyJWKClient(
            settings.CLERK_JWKS_URL
        )

    return _jwks_client


async def get_current_identity(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
) -> str:
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not settings.CLERK_ISSUER:
        raise HTTPException(
            status_code=503,
            detail="Authentication not configured",
        )

    token = credentials.credentials

    try:
        signing_key = get_jwks_client().get_signing_key_from_jwt(
            token
        )

        payload = jwt.decode(
            token,
            signing_key.key,
            algorithms=["RS256"],
            issuer=settings.CLERK_ISSUER,
            options={
                "require": [
                    "sub",
                    "iss",
                    "exp",
                    "nbf",
                    "iat",
                    "sid",
                ],
                "verify_aud": False,
            },
            leeway=5,
        )

        authorized_party = payload.get("azp")

        if (
            authorized_party is not None
            and authorized_party
            != settings.CLERK_AUTHORIZED_ORIGIN
        ):
            raise jwt.InvalidTokenError(
                "Unauthorized frontend origin"
            )

        user_id = payload.get("sub")

        if (
            not isinstance(user_id, str)
            or not user_id.startswith("user_")
        ):
            raise jwt.InvalidTokenError(
                "Invalid user identity"
            )

        if payload.get("sts") == "pending":
            raise jwt.InvalidTokenError(
                "Incomplete session"
            )

        return user_id

    except PyJWTError as exc:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired authentication token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
