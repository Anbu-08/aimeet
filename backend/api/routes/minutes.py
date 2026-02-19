"""
Meeting Minutes API Routes - Generate and retrieve meeting minutes.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from db.session import get_db
from models.meeting import Meeting
from models.minutes import MeetingMinutes
from models.transcript import TranscriptSegment
from services.llm_summarizer import llm_service

router = APIRouter(prefix="/minutes", tags=["minutes"])


@router.get("/{meeting_id}")
async def get_minutes(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Get generated minutes for a meeting."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    result = await db.execute(
        select(MeetingMinutes).where(MeetingMinutes.meeting_id == meeting_id)
    )
    minutes = result.scalar_one_or_none()

    if not minutes:
        raise HTTPException(status_code=404, detail="Minutes not yet generated for this meeting")

    return {
        "meeting": meeting.to_dict(),
        "minutes": minutes.to_dict(),
    }


@router.post("/{meeting_id}/regenerate")
async def regenerate_minutes(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Regenerate minutes for a meeting using the existing transcript."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    # Get existing transcript
    result = await db.execute(
        select(TranscriptSegment)
        .where(TranscriptSegment.meeting_id == meeting_id)
        .order_by(TranscriptSegment.timestamp_start)
    )
    segments = result.scalars().all()

    if not segments:
        raise HTTPException(status_code=400, detail="No transcript available to regenerate from")

    # Build transcript text
    full_transcript = "\n".join(
        [f"[{s.speaker}]: {s.text}" for s in segments]
    )

    # Calculate duration
    duration = "Unknown"
    if meeting.start_time and meeting.end_time:
        delta = meeting.end_time - meeting.start_time
        mins = int(delta.total_seconds() // 60)
        duration = f"{mins} minutes"

    # Regenerate
    minutes_data = await llm_service.generate_minutes(
        transcript=full_transcript,
        meeting_title=meeting.title,
        participants=meeting.participants or [],
        duration=duration,
    )

    # Update or create minutes
    existing_result = await db.execute(
        select(MeetingMinutes).where(MeetingMinutes.meeting_id == meeting_id)
    )
    existing = existing_result.scalar_one_or_none()

    if existing:
        existing.summary = minutes_data.get("summary", "")
        existing.key_points = minutes_data.get("key_points", [])
        existing.decisions = minutes_data.get("decisions", [])
        existing.action_items = minutes_data.get("action_items", [])
        existing.follow_ups = minutes_data.get("follow_ups", [])
        existing.raw_markdown = minutes_data.get("raw_markdown", "")
    else:
        new_minutes = MeetingMinutes(
            meeting_id=meeting_id,
            summary=minutes_data.get("summary", ""),
            key_points=minutes_data.get("key_points", []),
            decisions=minutes_data.get("decisions", []),
            action_items=minutes_data.get("action_items", []),
            follow_ups=minutes_data.get("follow_ups", []),
            raw_markdown=minutes_data.get("raw_markdown", ""),
        )
        db.add(new_minutes)

    await db.commit()

    return {
        "message": "Minutes regenerated successfully",
        "minutes": minutes_data,
    }
