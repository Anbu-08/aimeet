"""
AI Meeting Minutes - FastAPI Backend
Main application entry point.
"""
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

from config import settings
from db.session import init_db
from api.routes.meetings import router as meetings_router
from api.routes.transcription import router as transcription_router
from api.routes.minutes import router as minutes_router
from api.websocket.audio_handler import audio_websocket_handler

# Configure logging
logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events."""
    logger.info("🚀 Starting AI Meeting Minutes Backend...")
    await init_db()
    logger.info("✅ Database initialized")
    yield
    logger.info("👋 Shutting down...")


app = FastAPI(
    title="AI Meeting Minutes",
    description="Generate meeting minutes from Google Meet using AI",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allow all origins for extension compatibility
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API Routes
app.include_router(meetings_router, prefix="/api")
app.include_router(transcription_router, prefix="/api")
app.include_router(minutes_router, prefix="/api")


# WebSocket endpoint
@app.websocket("/ws/audio/{meeting_id}")
async def websocket_audio(websocket: WebSocket, meeting_id: str):
    await audio_websocket_handler(websocket, meeting_id)


# Serve frontend static files
frontend_dir = os.path.join(os.path.dirname(__file__), "..", "frontend")
if os.path.exists(frontend_dir):
    app.mount("/static", StaticFiles(directory=frontend_dir), name="frontend")

    @app.get("/")
    async def serve_frontend():
        return FileResponse(os.path.join(frontend_dir, "index.html"))

    @app.get("/meeting/{meeting_id}")
    async def serve_meeting_page(meeting_id: str):
        return FileResponse(os.path.join(frontend_dir, "meeting.html"))


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "AI Meeting Minutes",
        "version": "1.0.0",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
    )
