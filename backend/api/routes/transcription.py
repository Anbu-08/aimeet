"""
Transcription API Routes - Handle audio upload and transcript retrieval.
"""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional

from db.session import get_db
from models.meeting import Meeting
from models.transcript import TranscriptSegment
from services.minutes_generator import minutes_generator

router = APIRouter(prefix="/transcription", tags=["transcription"])


@router.post("/{meeting_id}/upload-audio")
async def upload_audio(
    meeting_id: str,
    audio: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Upload audio file for a meeting and process it.
    Transcribes the audio and generates meeting minutes.
    """
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    # Read audio data
    audio_data = await audio.read()

    if len(audio_data) == 0:
        raise HTTPException(status_code=400, detail="Empty audio file")

    # Process: transcribe + generate minutes
    result = await minutes_generator.process_meeting_audio(db, meeting_id, audio_data)

    if result.get("error"):
        raise HTTPException(status_code=500, detail=result["error"])

    return result


@router.post("/{meeting_id}/upload-text")
async def upload_text_transcript(
    meeting_id: str,
    transcript: str = Form(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Upload a text transcript directly (skip audio transcription).
    Useful for pasting meeting transcripts from other sources.
    """
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    result = await minutes_generator.generate_from_text(db, meeting_id, transcript)

    if result.get("error"):
        raise HTTPException(status_code=500, detail=result["error"])

    return result


@router.get("/{meeting_id}/transcript")
async def get_transcript(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Get the full transcript for a meeting."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    result = await db.execute(
        select(TranscriptSegment)
        .where(TranscriptSegment.meeting_id == meeting_id)
        .order_by(TranscriptSegment.timestamp_start)
    )
    segments = result.scalars().all()

    return {
        "meeting_id": meeting_id,
        "segments": [s.to_dict() for s in segments],
        "full_text": "\n".join(
            [f"[{s.speaker}] ({s.timestamp_start:.1f}s): {s.text}" for s in segments]
        ),
    }
