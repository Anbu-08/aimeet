"""
LLM Summarizer Service using Google Gemini 1.5 Flash.
Generates comprehensive meeting minutes from transcripts.
"""
import json
import logging
import re
from typing import Optional
import google.generativeai as genai
from config import settings

logger = logging.getLogger(__name__)

# Configure Gemini
genai.configure(api_key=settings.GEMINI_API_KEY)


class LLMSummarizerService:
    """Uses Gemini 1.5 Flash to generate meeting minutes from transcripts."""

    def __init__(self):
        self.model = genai.GenerativeModel(
            model_name="gemini-1.5-flash",
            generation_config={
                "temperature": 0.3,
                "top_p": 0.95,
                "top_k": 40,
                "max_output_tokens": 8192,
            },
        )

    async def generate_minutes(
        self,
        transcript: str,
        meeting_title: str = "Untitled Meeting",
        participants: list = None,
        duration: str = "Unknown",
    ) -> dict:
        """
        Generate structured meeting minutes from a transcript.
        Returns a dict with summary, key_points, decisions, action_items, follow_ups, and raw_markdown.
        """
        if not transcript or transcript.strip() == "":
            return self._empty_minutes()

        participants_str = ", ".join(participants) if participants else "Not specified"

        prompt = f"""You are an expert meeting minutes generator. Analyze the following meeting transcript and generate comprehensive, professional meeting minutes.

## Meeting Information
- **Title**: {meeting_title}
- **Participants**: {participants_str}
- **Duration**: {duration}

## Transcript
{transcript}

---

## Instructions
Generate the meeting minutes in the following JSON format. Be thorough and capture all important details:

{{
    "summary": "A comprehensive 2-3 paragraph summary of the entire meeting. Include the main purpose, key outcomes, and overall tone.",
    "key_points": [
        "Key discussion point 1 - with enough detail to understand the context",
        "Key discussion point 2",
        "Key discussion point 3"
    ],
    "decisions": [
        "Decision 1 - clearly state what was decided and by whom if applicable",
        "Decision 2"
    ],
    "action_items": [
        {{
            "task": "Description of the action item",
            "assignee": "Person responsible (or 'Unassigned')",
            "deadline": "Deadline if mentioned (or 'Not specified')",
            "priority": "high/medium/low"
        }}
    ],
    "follow_ups": [
        "Topic or item that needs follow-up in the next meeting",
        "Another follow-up item"
    ]
}}

IMPORTANT:
- Return ONLY valid JSON, no markdown code blocks or extra text
- If a section has no items, use an empty array []
- Be specific and actionable in action items
- Capture the essence of discussions, not just surface-level points
- Identify implicit action items (things people committed to doing)
"""

        try:
            response = await self.model.generate_content_async(prompt)
            response_text = response.text.strip()

            # Clean up response - remove markdown code blocks if present
            response_text = re.sub(r'^```json\s*', '', response_text)
            response_text = re.sub(r'\s*```$', '', response_text)
            response_text = response_text.strip()

            minutes_data = json.loads(response_text)

            # Generate formatted markdown
            raw_markdown = self._format_markdown(minutes_data, meeting_title, participants_str, duration)
            minutes_data["raw_markdown"] = raw_markdown

            return minutes_data

        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse Gemini response as JSON: {e}")
            logger.error(f"Response text: {response_text[:500]}")
            # Try to extract what we can
            return self._fallback_parse(response_text, meeting_title, participants_str, duration)
        except Exception as e:
            logger.error(f"Gemini API error: {e}")
            return self._empty_minutes(error=str(e))

    def _format_markdown(self, data: dict, title: str, participants: str, duration: str) -> str:
        """Format minutes data into clean Markdown."""
        md = f"""# Meeting Minutes: {title}

**Date**: {data.get('date', 'Today')}
**Duration**: {duration}
**Participants**: {participants}

---

## 📋 Summary

{data.get('summary', 'No summary available.')}

---

## 🔑 Key Discussion Points

"""
        for point in data.get("key_points", []):
            md += f"- {point}\n"

        md += "\n---\n\n## ✅ Decisions Made\n\n"
        decisions = data.get("decisions", [])
        if decisions:
            for i, decision in enumerate(decisions, 1):
                md += f"{i}. {decision}\n"
        else:
            md += "_No formal decisions were recorded._\n"

        md += "\n---\n\n## 🎯 Action Items\n\n"
        action_items = data.get("action_items", [])
        if action_items:
            md += "| # | Task | Assignee | Deadline | Priority |\n"
            md += "|---|------|----------|----------|----------|\n"
            for i, item in enumerate(action_items, 1):
                if isinstance(item, dict):
                    task = item.get("task", "")
                    assignee = item.get("assignee", "Unassigned")
                    deadline = item.get("deadline", "Not specified")
                    priority = item.get("priority", "medium")
                    priority_emoji = {"high": "🔴", "medium": "🟡", "low": "🟢"}.get(priority, "🟡")
                    md += f"| {i} | {task} | {assignee} | {deadline} | {priority_emoji} {priority.title()} |\n"
                else:
                    md += f"| {i} | {item} | Unassigned | Not specified | 🟡 Medium |\n"
        else:
            md += "_No action items were identified._\n"

        md += "\n---\n\n## 📌 Follow-up Items\n\n"
        follow_ups = data.get("follow_ups", [])
        if follow_ups:
            for item in follow_ups:
                md += f"- {item}\n"
        else:
            md += "_No follow-up items._\n"

        md += "\n---\n\n_Minutes generated by AI Meeting Minutes Assistant_\n"
        return md

    def _empty_minutes(self, error: str = None) -> dict:
        """Return empty minutes structure."""
        return {
            "summary": "No transcript was available to generate minutes." if not error else f"Error generating minutes: {error}",
            "key_points": [],
            "decisions": [],
            "action_items": [],
            "follow_ups": [],
            "raw_markdown": "# Meeting Minutes\n\n_No content available._\n",
        }

    def _fallback_parse(self, text: str, title: str, participants: str, duration: str) -> dict:
        """Attempt to extract minutes from non-JSON response."""
        data = {
            "summary": text[:1000] if text else "Could not parse meeting minutes.",
            "key_points": [],
            "decisions": [],
            "action_items": [],
            "follow_ups": [],
        }
        data["raw_markdown"] = self._format_markdown(data, title, participants, duration)
        return data


# Singleton instance
llm_service = LLMSummarizerService()
