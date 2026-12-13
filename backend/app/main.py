"""FastAPI application for the labeling tool."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db import init_db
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


@app.get("/api/health")
def health():
    """Report that the API is running."""
    return {"ok": True}
