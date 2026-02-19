"""
Meeting API Routes - CRUD operations for meetings.
"""
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from pydantic import BaseModel
from typing import Optional, List

from db.session import get_db
from models.meeting import Meeting, MeetingStatus

router = APIRouter(prefix="/meetings", tags=["meetings"])


class MeetingCreate(BaseModel):
    title: str = "Untitled Meeting"
    meet_url: Optional[str] = None
    participants: Optional[List[str]] = []


class MeetingUpdate(BaseModel):
    title: Optional[str] = None
    participants: Optional[List[str]] = None
    end_time: Optional[str] = None


@router.post("/start")
async def start_meeting(data: MeetingCreate, db: AsyncSession = Depends(get_db)):
    """Start a new meeting session."""
    meeting = Meeting(
        title=data.title,
        meet_url=data.meet_url,
        participants=data.participants or [],
        status=MeetingStatus.RECORDING,
        start_time=datetime.utcnow(),
    )
    db.add(meeting)
    await db.commit()
    await db.refresh(meeting)
    return {"message": "Meeting started", "meeting": meeting.to_dict()}


@router.post("/{meeting_id}/stop")
async def stop_meeting(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Stop a meeting recording."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    meeting.end_time = datetime.utcnow()
    if meeting.start_time:
        delta = meeting.end_time - meeting.start_time
        meeting.duration_seconds = str(int(delta.total_seconds()))

    meeting.status = MeetingStatus.PROCESSING
    await db.commit()
    await db.refresh(meeting)
    return {"message": "Meeting stopped", "meeting": meeting.to_dict()}


@router.get("/")
async def list_meetings(
    skip: int = 0,
    limit: int = 20,
    db: AsyncSession = Depends(get_db),
):
    """List all meetings, newest first."""
    result = await db.execute(
        select(Meeting).order_by(desc(Meeting.created_at)).offset(skip).limit(limit)
    )
    meetings = result.scalars().all()
    return {"meetings": [m.to_dict() for m in meetings]}


@router.get("/{meeting_id}")
async def get_meeting(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Get a specific meeting by ID."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return {"meeting": meeting.to_dict()}


@router.put("/{meeting_id}")
async def update_meeting(
    meeting_id: str,
    data: MeetingUpdate,
    db: AsyncSession = Depends(get_db),
):
    """Update meeting details."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    if data.title is not None:
        meeting.title = data.title
    if data.participants is not None:
        meeting.participants = data.participants
    if data.end_time is not None:
        meeting.end_time = datetime.fromisoformat(data.end_time)

    await db.commit()
    await db.refresh(meeting)
    return {"message": "Meeting updated", "meeting": meeting.to_dict()}


@router.delete("/{meeting_id}")
async def delete_meeting(meeting_id: str, db: AsyncSession = Depends(get_db)):
    """Delete a meeting and all associated data."""
    meeting = await db.get(Meeting, meeting_id)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")

    await db.delete(meeting)
    await db.commit()
    return {"message": "Meeting deleted"}
