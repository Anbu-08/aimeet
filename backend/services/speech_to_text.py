"""
Speech-to-Text Service using Deepgram API
Handles real-time audio transcription with speaker diarization.
"""
import json
import logging
from typing import Optional, Callable, Awaitable
from config import settings

logger = logging.getLogger(__name__)


class SpeechToTextService:
    """Handles audio transcription using Deepgram's Nova-2 model."""

    def __init__(self):
        self.api_key = settings.DEEPGRAM_API_KEY

    async def transcribe_audio_bytes(self, audio_data: bytes, language: str = "en") -> dict:
        """
        Transcribe audio bytes using Deepgram REST API.
        Returns transcript with speaker diarization.
        """
        import httpx

        url = "https://api.deepgram.com/v1/listen"
        params = {
            "model": "nova-2",
            "language": language,
            "punctuate": "true",
            "diarize": "true",
            "paragraphs": "true",
            "smart_format": "true",
            "utterances": "true",
        }

        headers = {
            "Authorization": f"Token {self.api_key}",
            "Content-Type": "audio/webm",
        }

        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                response = await client.post(url, params=params, headers=headers, content=audio_data)
                response.raise_for_status()
                result = response.json()
                return self._parse_deepgram_response(result)
        except Exception as e:
            logger.error(f"Deepgram transcription error: {e}")
            return {"segments": [], "full_text": "", "error": str(e)}

    def _parse_deepgram_response(self, response: dict) -> dict:
        """Parse Deepgram API response into structured transcript segments."""
        segments = []
        full_text_parts = []

        try:
            results = response.get("results", {})
            utterances = results.get("utterances", [])

            if utterances:
                for utterance in utterances:
                    segment = {
                        "speaker": f"Speaker {utterance.get('speaker', 0) + 1}",
                        "text": utterance.get("transcript", ""),
                        "timestamp_start": utterance.get("start", 0.0),
                        "timestamp_end": utterance.get("end", 0.0),
                        "confidence": utterance.get("confidence", 0.0),
                    }
                    segments.append(segment)
                    full_text_parts.append(f"[{segment['speaker']}]: {segment['text']}")
            else:
                # Fallback to channels/alternatives
                channels = results.get("channels", [])
                for channel in channels:
                    alternatives = channel.get("alternatives", [])
                    if alternatives:
                        alt = alternatives[0]
                        paragraphs = alt.get("paragraphs", {}).get("paragraphs", [])
                        for para in paragraphs:
                            for sentence in para.get("sentences", []):
                                segment = {
                                    "speaker": f"Speaker {para.get('speaker', 0) + 1}",
                                    "text": sentence.get("text", ""),
                                    "timestamp_start": sentence.get("start", 0.0),
                                    "timestamp_end": sentence.get("end", 0.0),
                                    "confidence": 0.9,
                                }
                                segments.append(segment)
                                full_text_parts.append(f"[{segment['speaker']}]: {segment['text']}")

        except Exception as e:
            logger.error(f"Error parsing Deepgram response: {e}")

        return {
            "segments": segments,
            "full_text": "\n".join(full_text_parts),
        }

    async def transcribe_chunk_realtime(self, audio_chunk: bytes) -> Optional[str]:
        """
        Quick transcription for real-time preview (lower accuracy, faster).
        Uses Deepgram's streaming-compatible endpoint.
        """
        import httpx

        url = "https://api.deepgram.com/v1/listen"
        params = {
            "model": "nova-2",
            "punctuate": "true",
            "smart_format": "true",
        }

        headers = {
            "Authorization": f"Token {self.api_key}",
            "Content-Type": "audio/webm",
        }

        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(url, params=params, headers=headers, content=audio_chunk)
                response.raise_for_status()
                result = response.json()
                channels = result.get("results", {}).get("channels", [])
                if channels:
                    alternatives = channels[0].get("alternatives", [])
                    if alternatives:
                        return alternatives[0].get("transcript", "")
        except Exception as e:
            logger.error(f"Real-time transcription error: {e}")

        return None


# Singleton instance
stt_service = SpeechToTextService()
