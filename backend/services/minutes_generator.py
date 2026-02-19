"""
Meeting Minutes Generator Service.
Orchestrates the full pipeline: audio -> transcript -> minutes.
"""
import logging
from datetime import datetime
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from models.meeting import Meeting, MeetingStatus
from models.transcript import TranscriptSegment
from models.minutes import MeetingMinutes
from services.speech_to_text import stt_service
from services.llm_summarizer import llm_service

logger = logging.getLogger(__name__)


class MinutesGeneratorService:
    """Orchestrates the full meeting minutes generation pipeline."""

    async def process_meeting_audio(
        self,
        db: AsyncSession,
        meeting_id: str,
        audio_data: bytes,
    ) -> dict:
        """
        Full pipeline: transcribe audio and generate minutes.
        1. Transcribe audio using Deepgram
        2. Store transcript segments in DB
        3. Generate minutes using Gemini
        4. Store minutes in DB
        5. Update meeting status
        """
        # Get meeting
        meeting = await db.get(Meeting, meeting_id)
        if not meeting:
            return {"error": "Meeting not found"}

        try:
            # Update status to processing
            meeting.status = MeetingStatus.PROCESSING
            await db.commit()

            # Step 1: Transcribe
            logger.info(f"Transcribing audio for meeting {meeting_id}...")
            transcript_result = await stt_service.transcribe_audio_bytes(audio_data)

            if transcript_result.get("error"):
                raise Exception(f"Transcription failed: {transcript_result['error']}")

            # Step 2: Store transcript segments
            segments = transcript_result.get("segments", [])
            for seg in segments:
                segment = TranscriptSegment(
                    meeting_id=meeting_id,
                    speaker=seg.get("speaker", "Unknown"),
                    text=seg.get("text", ""),
                    timestamp_start=seg.get("timestamp_start", 0.0),
                    timestamp_end=seg.get("timestamp_end", 0.0),
                    confidence=seg.get("confidence", 0.0),
                )
                db.add(segment)
            await db.commit()

            # Step 3: Generate minutes
            full_transcript = transcript_result.get("full_text", "")
            if not full_transcript:
                full_transcript = "\n".join([
                    f"[{seg.get('speaker', 'Unknown')}]: {seg.get('text', '')}"
                    for seg in segments
                ])

            # Calculate duration
            duration = "Unknown"
            if meeting.start_time and meeting.end_time:
                delta = meeting.end_time - meeting.start_time
                minutes = int(delta.total_seconds() // 60)
                duration = f"{minutes} minutes"

            logger.info(f"Generating minutes for meeting {meeting_id}...")
            minutes_data = await llm_service.generate_minutes(
                transcript=full_transcript,
                meeting_title=meeting.title,
                participants=meeting.participants or [],
                duration=duration,
            )

            # Step 4: Store minutes
            existing_minutes = await db.execute(
                select(MeetingMinutes).where(MeetingMinutes.meeting_id == meeting_id)
            )
            existing = existing_minutes.scalar_one_or_none()

            if existing:
                existing.summary = minutes_data.get("summary", "")
                existing.key_points = minutes_data.get("key_points", [])
                existing.decisions = minutes_data.get("decisions", [])
                existing.action_items = minutes_data.get("action_items", [])
                existing.follow_ups = minutes_data.get("follow_ups", [])
                existing.raw_markdown = minutes_data.get("raw_markdown", "")
                existing.generated_at = datetime.utcnow()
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

            # Step 5: Update meeting status
            meeting.status = MeetingStatus.COMPLETED
            await db.commit()

            logger.info(f"Minutes generated successfully for meeting {meeting_id}")
            return {
                "meeting_id": meeting_id,
                "status": "completed",
                "minutes": minutes_data,
                "transcript_segments": len(segments),
            }

        except Exception as e:
            logger.error(f"Error processing meeting {meeting_id}: {e}")
            meeting.status = MeetingStatus.FAILED
            await db.commit()
            return {"error": str(e), "meeting_id": meeting_id}

    async def generate_from_text(
        self,
        db: AsyncSession,
        meeting_id: str,
        transcript_text: str,
    ) -> dict:
        """Generate minutes from a raw text transcript (no audio processing)."""
        meeting = await db.get(Meeting, meeting_id)
        if not meeting:
            return {"error": "Meeting not found"}

        try:
            meeting.status = MeetingStatus.PROCESSING
            await db.commit()

            # Store the text as a single transcript segment
            segment = TranscriptSegment(
                meeting_id=meeting_id,
                speaker="Transcript",
                text=transcript_text,
                timestamp_start=0.0,
                timestamp_end=0.0,
                confidence=1.0,
            )
            db.add(segment)
            await db.commit()

            # Generate minutes
            duration = "Unknown"
            if meeting.start_time and meeting.end_time:
                delta = meeting.end_time - meeting.start_time
                minutes = int(delta.total_seconds() // 60)
                duration = f"{minutes} minutes"

            minutes_data = await llm_service.generate_minutes(
                transcript=transcript_text,
                meeting_title=meeting.title,
                participants=meeting.participants or [],
                duration=duration,
            )

            # Store minutes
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

            meeting.status = MeetingStatus.COMPLETED
            await db.commit()

            return {
                "meeting_id": meeting_id,
                "status": "completed",
                "minutes": minutes_data,
            }

        except Exception as e:
            logger.error(f"Error generating from text for meeting {meeting_id}: {e}")
            meeting.status = MeetingStatus.FAILED
            await db.commit()
            return {"error": str(e)}


# Singleton
minutes_generator = MinutesGeneratorService()
