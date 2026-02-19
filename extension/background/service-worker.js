/**
 * Chrome Extension — Background Service Worker
 * Manages audio capture, WebSocket communication, and extension state.
 */

const BACKEND_URL = 'http://localhost:8000';
const API_BASE = `${BACKEND_URL}/api`;

// ── State ──
let currentMeetingId = null;
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let wsConnection = null;

// ── Message Handling ──
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.type) {
        case 'START_RECORDING':
            handleStartRecording(message.data, sender.tab)
                .then(result => sendResponse(result))
                .catch(err => sendResponse({ error: err.message }));
            return true; // Keep channel open for async response

        case 'STOP_RECORDING':
            handleStopRecording()
                .then(result => sendResponse(result))
                .catch(err => sendResponse({ error: err.message }));
            return true;

        case 'GET_STATE':
            sendResponse({
                isRecording,
                meetingId: currentMeetingId,
            });
            return false;

        case 'MEETING_DETECTED':
            handleMeetingDetected(message.data);
            sendResponse({ ok: true });
            return false;

        default:
            sendResponse({ error: 'Unknown message type' });
            return false;
    }
});

// ── Start Recording ──
async function handleStartRecording(data, tab) {
    if (isRecording) {
        return { error: 'Already recording' };
    }

    try {
        // Create meeting on backend
        const meetingTitle = data?.title || `Google Meet — ${new Date().toLocaleString()}`;
        const participants = data?.participants || [];

        const response = await fetch(`${API_BASE}/meetings/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: meetingTitle, participants }),
        });

        if (!response.ok) throw new Error('Failed to create meeting');
        const result = await response.json();
        currentMeetingId = result.meeting.id;

        // Capture tab audio
        const streamId = await chrome.tabCapture.getMediaStreamId({
            targetTabId: tab?.id,
        });

        // Send stream ID to offscreen or content script
        isRecording = true;

        // Store state
        await chrome.storage.local.set({
            isRecording: true,
            meetingId: currentMeetingId,
            meetingTitle,
            startTime: Date.now(),
        });

        // Notify content script
        if (tab?.id) {
            chrome.tabs.sendMessage(tab.id, {
                type: 'RECORDING_STARTED',
                meetingId: currentMeetingId,
                streamId,
            });
        }

        return {
            success: true,
            meetingId: currentMeetingId,
            streamId,
        };
    } catch (error) {
        console.error('Start recording error:', error);
        return { error: error.message };
    }
}

// ── Stop Recording ──
async function handleStopRecording() {
    if (!isRecording || !currentMeetingId) {
        return { error: 'Not recording' };
    }

    try {
        // Stop the meeting on backend
        await fetch(`${API_BASE}/meetings/${currentMeetingId}/stop`, {
            method: 'POST',
        });

        // Close WebSocket if open
        if (wsConnection) {
            wsConnection.close();
            wsConnection = null;
        }

        const meetingId = currentMeetingId;

        // Reset state
        isRecording = false;
        currentMeetingId = null;
        audioChunks = [];

        await chrome.storage.local.set({
            isRecording: false,
            meetingId: null,
        });

        // Notify all Google Meet tabs
        const tabs = await chrome.tabs.query({ url: 'https://meet.google.com/*' });
        tabs.forEach(tab => {
            chrome.tabs.sendMessage(tab.id, {
                type: 'RECORDING_STOPPED',
                meetingId,
            }).catch(() => { }); // Ignore errors for inactive tabs
        });

        return {
            success: true,
            meetingId,
            dashboardUrl: `${BACKEND_URL}/meeting/${meetingId}`,
        };
    } catch (error) {
        console.error('Stop recording error:', error);
        return { error: error.message };
    }
}

// ── Handle Meeting Detection ──
function handleMeetingDetected(data) {
    console.log('Meeting detected:', data);
    // Store meeting info for quick access
    chrome.storage.local.set({
        detectedMeeting: {
            url: data.url,
            title: data.title,
            participants: data.participants,
            timestamp: Date.now(),
        },
    });
}

// ── Handle audio data from content script ──
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'AUDIO_DATA' && currentMeetingId) {
        // Buffer audio data
        audioChunks.push(message.data);

        // Send to backend when we have enough data
        if (audioChunks.length >= 5) {
            sendAudioToBackend(currentMeetingId, audioChunks);
            audioChunks = [];
        }
        sendResponse({ ok: true });
    }
});

async function sendAudioToBackend(meetingId, chunks) {
    try {
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const formData = new FormData();
        formData.append('audio', blob, 'recording.webm');

        await fetch(`${API_BASE}/transcription/${meetingId}/upload-audio`, {
            method: 'POST',
            body: formData,
        });
    } catch (error) {
        console.error('Error sending audio:', error);
    }
}

// ── Extension icon badge ──
function updateBadge(recording) {
    if (recording) {
        chrome.action.setBadgeText({ text: 'REC' });
        chrome.action.setBadgeBackgroundColor({ color: '#ef4444' });
    } else {
        chrome.action.setBadgeText({ text: '' });
    }
}

// Watch for state changes  
chrome.storage.onChanged.addListener((changes) => {
    if (changes.isRecording) {
        updateBadge(changes.isRecording.newValue);
    }
});
