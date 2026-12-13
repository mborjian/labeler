"""FastAPI application for the labeling tool."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from .db import init_db
from .i18n import locale_from_header, reset_locale, set_locale
from .routers import auth, export, phases, projects, users, work


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Prepare the database before the first request."""
    init_db()
    yield


app = FastAPI(title="برچسب‌زن داده", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3000", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (auth, users, projects, phases, work, export):
    app.include_router(module.router)


@app.middleware("http")
async def locale_middleware(request: Request, call_next):
    """Bind the request language for the messages of this response."""
    token = set_locale(locale_from_header(request.headers.get("accept-language")))
    try:
        return await call_next(request)
    finally:
        reset_locale(token)


@app.get("/api/health")
def health():
    """Report that the API is running."""
    return {"ok": True}
