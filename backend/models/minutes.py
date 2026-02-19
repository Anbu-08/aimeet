import uuid
from datetime import datetime
from sqlalchemy import Column, String, DateTime, ForeignKey, Text, JSON
from sqlalchemy.orm import relationship
from db.session import Base


class MeetingMinutes(Base):
    __tablename__ = "meeting_minutes"

    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    meeting_id = Column(String, ForeignKey("meetings.id"), nullable=False, unique=True)
    summary = Column(Text, default="")
    key_points = Column(JSON, default=list)
    decisions = Column(JSON, default=list)
    action_items = Column(JSON, default=list)
    follow_ups = Column(JSON, default=list)
    raw_markdown = Column(Text, default="")
    generated_at = Column(DateTime, default=datetime.utcnow)

    # Relationship
    meeting = relationship("Meeting", back_populates="minutes")

    def to_dict(self):
        return {
            "id": self.id,
            "meeting_id": self.meeting_id,
            "summary": self.summary,
            "key_points": self.key_points or [],
            "decisions": self.decisions or [],
            "action_items": self.action_items or [],
            "follow_ups": self.follow_ups or [],
            "raw_markdown": self.raw_markdown,
            "generated_at": self.generated_at.isoformat() if self.generated_at else None,
        }
