import uuid
from datetime import datetime
from sqlalchemy import Column, String, Float, DateTime, ForeignKey, Text
from sqlalchemy.orm import relationship
from db.session import Base


class TranscriptSegment(Base):
    __tablename__ = "transcript_segments"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    meeting_id = Column(String, ForeignKey("meetings.id"), nullable=False)
    speaker = Column(String, default="Unknown Speaker")
    text = Column(Text, nullable=False)
    timestamp_start = Column(Float, default=0.0)
    timestamp_end = Column(Float, default=0.0)
    confidence = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationship
    meeting = relationship("Meeting", back_populates="transcript_segments")

    def to_dict(self):
        return {
            "id": self.id,
            "meeting_id": self.meeting_id,
            "speaker": self.speaker,
            "text": self.text,
            "timestamp_start": self.timestamp_start,
            "timestamp_end": self.timestamp_end,
            "confidence": self.confidence,
        }
