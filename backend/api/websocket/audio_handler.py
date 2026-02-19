"""
WebSocket handler for real-time audio streaming.
Receives audio chunks from the Chrome extension and processes them.
"""
import asyncio
import logging
from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.ext.asyncio import AsyncSession

from db.session import async_session
from models.meeting import Meeting, MeetingStatus
from models.transcript import TranscriptSegment
from services.speech_to_text import stt_service

logger = logging.getLogger(__name__)


class AudioConnectionManager:
    """Manages active WebSocket connections for audio streaming."""

    def __init__(self):
        self.active_connections: dict[str, WebSocket] = {}
        self.audio_buffers: dict[str, bytearray] = {}

    async def connect(self, meeting_id: str, websocket: WebSocket):
        await websocket.accept()
        self.active_connections[meeting_id] = websocket
        self.audio_buffers[meeting_id] = bytearray()
        logger.info(f"WebSocket connected for meeting {meeting_id}")

    def disconnect(self, meeting_id: str):
        self.active_connections.pop(meeting_id, None)
        self.audio_buffers.pop(meeting_id, None)
        logger.info(f"WebSocket disconnected for meeting {meeting_id}")

    async def send_transcript(self, meeting_id: str, data: dict):
        ws = self.active_connections.get(meeting_id)
        if ws:
            try:
                await ws.send_json(data)
            except Exception as e:
                logger.error(f"Error sending to WebSocket: {e}")


manager = AudioConnectionManager()


async def audio_websocket_handler(websocket: WebSocket, meeting_id: str):
    """
    Handle real-time audio WebSocket connection.
    Receives audio chunks, buffers them, and periodically transcribes.
    """
    await manager.connect(meeting_id, websocket)

    try:
        while True:
            # Receive binary audio data
            data = await websocket.receive_bytes()

            # Add to buffer
            manager.audio_buffers[meeting_id].extend(data)
            buffer = manager.audio_buffers[meeting_id]

            # Process when buffer reaches ~10 seconds of audio (~160KB for webm)
            if len(buffer) >= 160000:
                audio_chunk = bytes(buffer)
                manager.audio_buffers[meeting_id] = bytearray()

                # Transcribe in background
                asyncio.create_task(
                    process_audio_chunk(meeting_id, audio_chunk)
                )

    except WebSocketDisconnect:
        # Process any remaining buffer
        remaining = bytes(manager.audio_buffers.get(meeting_id, b""))
        if remaining and len(remaining) > 1000:
            await process_audio_chunk(meeting_id, remaining)

        manager.disconnect(meeting_id)
    except Exception as e:
        logger.error(f"WebSocket error for meeting {meeting_id}: {e}")
        manager.disconnect(meeting_id)


async def process_audio_chunk(meeting_id: str, audio_data: bytes):
    """Process an audio chunk: transcribe and store."""
    try:
        # Quick transcription for real-time preview
        transcript = await stt_service.transcribe_chunk_realtime(audio_data)

        if transcript:
            # Store in database
            async with async_session() as db:
                segment = TranscriptSegment(
                    meeting_id=meeting_id,
                    speaker="Live Speaker",
                    text=transcript,
                    confidence=0.8,
                )
                db.add(segment)
                await db.commit()

            # Send back to extension for live preview
            await manager.send_transcript(meeting_id, {
                "type": "transcript",
                "text": transcript,
                "meeting_id": meeting_id,
            })

    except Exception as e:
        logger.error(f"Error processing audio chunk: {e}")
