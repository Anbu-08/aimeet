# AI Meeting Minutes (AIMeet) 🎙️

> Automatically generate comprehensive meeting minutes from Google Meet using AI.

## 🌟 Features

- **🎙️ Audio Capture** — Record audio from Google Meet tabs via Chrome Extension
- **📝 Auto-Transcription** — Real-time speech-to-text using Deepgram Nova-2
- **🧠 AI Minutes Generation** — Gemini 1.5 Flash generates structured meeting minutes
- **✅ Action Items** — Automatically extracts tasks, assignees, and deadlines
- **📊 Dashboard** — Beautiful web dashboard to view all meetings and minutes
- **📥 Export** — Download minutes as Markdown files
- **🔄 Regenerate** — Re-generate minutes with one click

## 🏗️ Architecture

```
┌─────────────────────────┐     ┌────────────────────────┐
│  Chrome Extension       │────▶│  FastAPI Backend        │
│  • Audio Capture        │     │  • WebSocket Server     │
│  • Meeting Detection    │     │  • Deepgram STT         │
│  • Recording Controls   │     │  • Gemini Summarizer    │
└─────────────────────────┘     │  • SQLite Database      │
                                └────────────────────────┘
                                          │
                                ┌─────────▼──────────────┐
                                │  Frontend Dashboard     │
                                │  • Meeting List         │
                                │  • Minutes Viewer       │
                                │  • Transcript View      │
                                └─────────────────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Python 3.10+
- Google Chrome browser
- API Keys (see below)

### 1. Get API Keys

| Service | Link | Free Tier |
|---------|------|-----------|
| **Gemini** | [aistudio.google.com](https://aistudio.google.com/app/apikey) | 15 RPM free |
| **Deepgram** | [console.deepgram.com](https://console.deepgram.com) | $200 credit |

### 2. Setup Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Mac/Linux

# Install dependencies
pip install -r requirements.txt

# Add your API keys
# Edit .env file and add your GEMINI_API_KEY and DEEPGRAM_API_KEY

# Start the server
python main.py
```

The server will start at `http://localhost:8000`

### 3. Load Chrome Extension

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (top right toggle)
3. Click **Load unpacked**
4. Select the `extension/` folder
5. Pin the AIMeet extension from the toolbar

### 4. Use It!

1. **Join a Google Meet call**
2. **Click the AIMeet extension** icon
3. **Press "Start Recording"** to capture audio
4. **Press "Stop Recording"** when done
5. **View your AI-generated minutes** on the dashboard

### Alternative: Upload Transcript Manually

1. Go to `http://localhost:8000` (Dashboard)
2. Click **"Upload Transcript"**
3. Paste your meeting transcript text
4. Click **"Generate Minutes"**

## 📂 Project Structure

```
aimeet/
├── backend/                    # FastAPI Python Backend
│   ├── main.py                 # App entry point
│   ├── config.py               # Configuration
│   ├── requirements.txt        # Python dependencies
│   ├── .env                    # API keys (edit this!)
│   ├── api/
│   │   ├── routes/             # REST API endpoints
│   │   │   ├── meetings.py     # Meeting CRUD
│   │   │   ├── transcription.py # Audio/text upload
│   │   │   └── minutes.py      # Minutes generation
│   │   └── websocket/
│   │       └── audio_handler.py # Real-time audio WebSocket
│   ├── services/
│   │   ├── speech_to_text.py   # Deepgram integration
│   │   ├── llm_summarizer.py   # Gemini integration
│   │   └── minutes_generator.py # Pipeline orchestrator
│   ├── models/                 # SQLAlchemy models
│   │   ├── meeting.py
│   │   ├── transcript.py
│   │   └── minutes.py
│   └── db/
│       └── session.py          # Database setup
│
├── frontend/                   # Web Dashboard
│   ├── index.html              # Main dashboard
│   ├── meeting.html            # Meeting detail page
│   ├── styles.css              # Design system
│   ├── meeting.css             # Meeting page styles
│   ├── app.js                  # Dashboard logic
│   └── meeting-detail.js       # Meeting detail logic
│
├── extension/                  # Chrome Extension
│   ├── manifest.json           # Extension manifest v3
│   ├── background/
│   │   └── service-worker.js   # Background logic
│   ├── popup/
│   │   ├── popup.html          # Extension popup UI
│   │   ├── popup.css
│   │   └── popup.js
│   ├── content/
│   │   ├── content.js          # Google Meet injection
│   │   └── content.css         # Recording indicator
│   └── icons/                  # Extension icons
│
└── README.md
```

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/meetings/start` | Start a new meeting |
| POST | `/api/meetings/{id}/stop` | Stop a meeting |
| GET | `/api/meetings/` | List all meetings |
| GET | `/api/meetings/{id}` | Get meeting details |
| DELETE | `/api/meetings/{id}` | Delete a meeting |
| POST | `/api/transcription/{id}/upload-audio` | Upload audio file |
| POST | `/api/transcription/{id}/upload-text` | Upload text transcript |
| GET | `/api/transcription/{id}/transcript` | Get transcript |
| GET | `/api/minutes/{id}` | Get meeting minutes |
| POST | `/api/minutes/{id}/regenerate` | Regenerate minutes |
| WS | `/ws/audio/{id}` | Real-time audio streaming |

## 🧠 AI Stack

| Component | Technology | Purpose |
|-----------|-----------|---------|
| Speech-to-Text | Deepgram Nova-2 | Transcription + speaker diarization |
| LLM | Gemini 1.5 Flash | Meeting summarization |
| Database | SQLite / PostgreSQL | Data persistence |
| Backend | FastAPI | REST API + WebSocket |
| Extension | Chrome Manifest V3 | Browser integration |

## 📋 Generated Minutes Include

1. **📋 Meeting Summary** — Comprehensive overview
2. **🔑 Key Discussion Points** — Important topics covered
3. **✅ Decisions Made** — What was agreed upon
4. **🎯 Action Items** — Tasks with assignees, deadlines, priorities
5. **📌 Follow-up Items** — Topics for next meeting
6. **🗣️ Full Transcript** — Speaker-attributed transcript

## 🛠️ Development

```bash
# Run backend in dev mode (auto-reload)
cd backend
python main.py

# The frontend is served by FastAPI at http://localhost:8000
```

## 📄 License

MIT License — Feel free to use and modify!
