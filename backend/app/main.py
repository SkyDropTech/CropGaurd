from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.deps import get_settings
from app.api.routes import assistant, auth, field_cases, health, reports
from app.core.rate_limit import SlidingWindowRateLimiter


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="CropGuard API",
        version="0.3.0",
        description="Offline-first hybrid AI crop disease detection backend.",
    )

    app.add_middleware(SlidingWindowRateLimiter, max_requests=120, window_seconds=60)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router, prefix="/api/v1")
    app.include_router(auth.router, prefix="/api/v1")
    app.include_router(reports.router, prefix="/api/v1")
    app.include_router(field_cases.router, prefix="/api/v1")
    app.include_router(assistant.router, prefix="/api/v1")
    return app


app = create_app()
