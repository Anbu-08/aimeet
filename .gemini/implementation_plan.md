# AI Meeting Minutes - Google Meet Extension
## Complete Implementation Plan

---

## Phase 1: Project Setup & Foundation (Day 1-2)

### 1.1 Project Structure
```
aimeet/
├── extension/                  # Chrome Extension (Frontend)
│   ├── manifest.json           # Extension manifest v3
│   ├── popup/                  # Extension popup UI
│   │   ├── popup.html
│   │   ├── popup.css
│   │   └── popup.js
│   ├── content/                # Content scripts (injected into Google Meet)
│   │   ├── content.js          # Audio capture & meeting detection
│   │   └── content.css
│   ├── background/             # Background service worker
│   │   └── service-worker.js   # WebSocket management, state
│   ├── options/                # Settings page
│   │   ├── options.html
│   │   └── options.js
│   ├── icons/                  # Extension icons
│   └── assets/                 # Static assets
│
├── backend/                    # Python FastAPI Backend
│   ├── main.py                 # FastAPI app entry
│   ├── config.py               # Configuration & env vars
│   ├── requirements.txt
│   ├── .env                    # Environment variables
│   ├── api/
│   │   ├── __init__.py
│   │   ├── routes/
│   │   │   ├── meetings.py     # Meeting CRUD endpoints
│   │   │   ├── transcription.py # Transcription endpoints
│   │   │   ├── minutes.py      # Minutes generation endpoints
│   │   │   └── auth.py         # Authentication
│   │   └── websocket/
│   │       └── audio_handler.py # Real-time audio WebSocket
│   ├── services/
│   │   ├── __init__.py
│   │   ├── speech_to_text.py   # Google STT / Deepgram integration
│   │   ├── llm_summarizer.py   # Gemini LLM summarization
│   │   ├── minutes_generator.py # Meeting minutes formatting
│   │   └── speaker_detection.py # Speaker diarization
│   ├── models/
│   │   ├── __init__.py
│   │   ├── meeting.py          # Meeting SQLAlchemy model
│   │   ├── transcript.py       # Transcript model
│   │   └── minutes.py          # Minutes model
│   ├── db/
│   │   ├── __init__.py
│   │   ├── session.py          # Database session
│   │   └── migrations/
│   └── utils/
│       ├── __init__.py
│       └── helpers.py
│
└── README.md
```

### 1.2 Tech Stack Summary
| Layer | Technology | Purpose |
|-------|-----------|---------|
| Extension | Chrome Extension Manifest V3 | Browser integration |
| Extension UI | HTML/CSS/Vanilla JS | Popup & options UI |
| Backend Framework | FastAPI (Python) | REST API + WebSocket |
| Speech-to-Text | Deepgram API | Real-time transcription |
| LLM | Google Gemini 1.5 Flash | Summarization & minutes |
| Database | SQLite (dev) / PostgreSQL (prod) | Data persistence |
| Real-time Comm | WebSocket | Audio streaming |
| Auth | JWT Tokens | User authentication |

---

## Phase 2: Chrome Extension Development (Day 2-5)

### 2.1 Manifest Configuration (manifest.json)
- Use Manifest V3 (required for Chrome Web Store)
- Permissions needed:
  - `tabCapture` - Capture audio from Google Meet tab
  - `activeTab` - Access current tab
  - `storage` - Store settings & meeting data
  - `identity` - Google OAuth integration
- Host permissions: `https://meet.google.com/*`

### 2.2 Content Script (content.js)
**Purpose**: Injected into Google Meet pages to:
1. **Detect meeting start/end** — Monitor DOM for meeting state changes
2. **Capture tab audio** — Use `chrome.tabCapture` API to capture audio stream
3. **Extract participant names** — Parse DOM for participant list
4. **Send audio chunks** — Stream audio data to background service worker
5. **UI overlay** — Show recording indicator on Meet page

**Key Implementation Details**:
- Use `MediaRecorder` API with `audio/webm` codec
- Send audio chunks every 5-10 seconds via messaging
- Monitor `.meeting-participants` DOM elements for speaker detection

### 2.3 Background Service Worker (service-worker.js)
**Purpose**: Persistent background logic
1. **WebSocket connection** — Maintain connection to backend
2. **Audio forwarding** — Receive audio from content script, forward to backend
3. **State management** — Track meeting status, recording state
4. **Notification handling** — Show notifications when minutes are ready

### 2.4 Popup UI (popup.html/js)
**Features**:
- Start/Stop recording button
- Live transcription preview
- Meeting status indicator
- Link to view generated minutes
- Settings access

---

## Phase 3: Backend API Development (Day 3-7)

### 3.1 FastAPI Setup (main.py)
```python
# Core endpoints:
# POST /api/meetings/start          - Start new meeting session
# POST /api/meetings/{id}/stop      - Stop meeting, trigger summarization
# GET  /api/meetings/{id}           - Get meeting details
# GET  /api/meetings/{id}/transcript - Get full transcript
# GET  /api/meetings/{id}/minutes   - Get generated minutes
# POST /api/meetings/{id}/regenerate - Regenerate minutes with different settings
# WS   /ws/audio/{meeting_id}       - WebSocket for real-time audio
```

### 3.2 WebSocket Audio Handler
1. Receive audio chunks from extension via WebSocket
2. Buffer audio data (5-10 second windows)
3. Send buffered audio to Speech-to-Text API
4. Store transcript segments with timestamps
5. Real-time transcript updates back to extension

### 3.3 Speech-to-Text Service
**Primary: Deepgram API**
- Real-time streaming transcription
- Built-in speaker diarization
- Supports multiple languages
- ~$0.0043 per minute (very affordable)

```python
# Pseudocode
async def transcribe_audio(audio_chunk):
    deepgram = Deepgram(DEEPGRAM_API_KEY)
    response = await deepgram.transcription.live({
        'punctuate': True,
        'diarize': True,
        'language': 'en',
        'model': 'nova-2'
    })
    return response.transcript
```

### 3.4 LLM Summarization Service (Gemini 1.5 Flash)
```python
# Pseudocode
async def generate_minutes(transcript: str, meeting_metadata: dict):
    model = genai.GenerativeModel('gemini-1.5-flash')
    
    prompt = f"""
    You are a professional meeting minutes generator.
    
    Given the following meeting transcript, generate comprehensive meeting minutes.
    
    Meeting: {meeting_metadata['title']}
    Date: {meeting_metadata['date']}
    Participants: {meeting_metadata['participants']}
    
    TRANSCRIPT:
    {transcript}
    
    Generate the following sections:
    1. **Meeting Summary** (2-3 paragraphs)
    2. **Key Discussion Points** (bullet points)
    3. **Decisions Made** (numbered list)
    4. **Action Items** (with assignee and deadline if mentioned)
    5. **Follow-up Items** (items needing future discussion)
    6. **Notable Quotes** (important statements)
    
    Format the output in clean Markdown.
    """
    
    response = await model.generate_content_async(prompt)
    return response.text
```

---

## Phase 4: Meeting Minutes Generation (Day 5-8)

### 4.1 Minutes Generator Service
**Input**: Full transcript + meeting metadata
**Output**: Structured meeting minutes with:

| Section | Description |
|---------|-------------|
| **Summary** | High-level overview of the meeting |
| **Key Points** | Important discussion topics |
| **Decisions** | Decisions made during meeting |
| **Action Items** | Tasks assigned with owners |
| **Follow-ups** | Items for future meetings |
| **Timeline** | Key moments with timestamps |

### 4.2 Smart Features
1. **Topic Segmentation** — Auto-detect topic changes
2. **Sentiment Analysis** — Identify agreement/disagreement
3. **Action Item Extraction** — NLP to find commitments
4. **Speaker Attribution** — Who said what
5. **Priority Detection** — Urgent vs normal items

---

## Phase 5: Database & Storage (Day 4-6)

### 5.1 Database Models
```
Meeting:
  - id (UUID)
  - title (string)
  - start_time (datetime)
  - end_time (datetime)
  - participants (JSON)
  - status (enum: recording, processing, completed)
  - meet_url (string)

Transcript:
  - id (UUID)
  - meeting_id (FK -> Meeting)
  - speaker (string)
  - text (string)
  - timestamp_start (float)
  - timestamp_end (float)
  - confidence (float)

Minutes:
  - id (UUID)
  - meeting_id (FK -> Meeting)
  - summary (text)
  - key_points (JSON)
  - decisions (JSON)
  - action_items (JSON)
  - follow_ups (JSON)
  - raw_markdown (text)
  - generated_at (datetime)
```

---

## Phase 6: Integration & Polish (Day 7-10)

### 6.1 Minutes Display UI
- Create a beautiful web dashboard to view all meetings
- Individual meeting page with:
  - Full transcript (searchable)
  - AI-generated minutes
  - Export options (PDF, DOCX, TXT)
  - Share via email/link

### 6.2 Export Features
- **PDF Export** — Clean, formatted PDF with branding
- **DOCX Export** — Editable Word document
- **Email** — Send minutes to all participants
- **Slack/Teams** — Post to channels (future)

### 6.3 Settings & Configuration
- API key management
- Language preferences
- Summary detail level (brief/detailed/comprehensive)
- Auto-transcribe on meeting start
- Data retention policies

---

## Phase 7: Testing & Deployment (Day 9-12)

### 7.1 Testing
- Unit tests for backend services
- Integration tests for API endpoints
- Extension testing in Chrome
- End-to-end meeting simulation

### 7.2 Deployment
- Backend: AWS EC2 / Google Cloud Run / Railway
- Database: AWS RDS PostgreSQL / Cloud SQL
- Extension: Chrome Web Store (developer account needed)

---

## API Keys Required
| Service | Purpose | Cost |
|---------|---------|------|
| **Google Gemini API** | LLM Summarization | Free tier: 15 RPM, then ~$0.075/1M tokens |
| **Deepgram API** | Speech-to-Text | Free tier: $200 credit, then ~$0.0043/min |
| **Chrome Web Store** | Extension publishing | One-time $5 developer fee |

---

## Getting Started - Step by Step

### Step 1: Set up the Backend
```bash
cd aimeet
mkdir backend && cd backend
python -m venv venv
venv\Scripts\activate
pip install fastapi uvicorn python-dotenv google-generativeai deepgram-sdk sqlalchemy aiosqlite websockets python-multipart
```

### Step 2: Set up the Extension
```bash
cd aimeet
mkdir -p extension/popup extension/content extension/background extension/icons
```

### Step 3: Get API Keys
1. Go to https://aistudio.google.com/app/apikey → Get Gemini API key
2. Go to https://console.deepgram.com → Get Deepgram API key

### Step 4: Build & Test
1. Start backend: `uvicorn main:app --reload`
2. Load extension in Chrome: `chrome://extensions` → Load unpacked
3. Join a Google Meet → Test recording

---

## Estimated Timeline
| Phase | Duration | Status |
|-------|----------|--------|
| Project Setup | Day 1-2 | 🔲 |
| Chrome Extension | Day 2-5 | 🔲 |
| Backend API | Day 3-7 | 🔲 |
| Minutes Generation | Day 5-8 | 🔲 |
| Database & Storage | Day 4-6 | 🔲 |
| Integration | Day 7-10 | 🔲 |
| Testing & Deploy | Day 9-12 | 🔲 |
