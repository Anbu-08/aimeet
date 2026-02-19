/**
 * Chrome Extension — Popup Script
 * Handles UI interactions and communicates with background service worker.
 */

const DASHBOARD_URL = 'http://localhost:8000';

let isRecording = false;
let durationInterval = null;
let startTime = null;

// ── Initialize ──
document.addEventListener('DOMContentLoaded', async () => {
    await loadState();
    checkIfOnMeet();
});

// ── Load State ──
async function loadState() {
    try {
        const response = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
        if (response) {
            isRecording = response.isRecording;
            updateUI();
        }

        // Also check storage
        const data = await chrome.storage.local.get(['isRecording', 'startTime', 'meetingTitle']);
        if (data.isRecording) {
            isRecording = true;
            startTime = data.startTime;
            if (data.meetingTitle) {
                document.getElementById('meetingName').textContent = data.meetingTitle;
            }
            startDurationTimer();
        }
        updateUI();
    } catch (error) {
        console.error('Error loading state:', error);
    }
}

// ── Check if on Google Meet ──
async function checkIfOnMeet() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const isOnMeet = tab?.url?.includes('meet.google.com');

        if (!isOnMeet && !isRecording) {
            // Show "not on meet" message
            const statusSection = document.getElementById('statusSection');
            statusSection.innerHTML = `
                <div class="not-on-meet">
                    <div class="not-on-meet-icon">
                        <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                            <rect x="2" y="3" width="20" height="14" rx="2"/>
                            <path d="M8 21h8M12 17v4"/>
                        </svg>
                    </div>
                    <h3>Open Google Meet</h3>
                    <p>Navigate to a Google Meet call to start recording meeting minutes.</p>
                </div>
            `;
            document.getElementById('mainActionBtn').disabled = true;
            document.getElementById('mainActionBtn').style.opacity = '0.5';
        }

        // Try to get meeting info from content script
        if (isOnMeet) {
            const meetInfo = await chrome.storage.local.get(['detectedMeeting']);
            if (meetInfo.detectedMeeting) {
                document.getElementById('meetingInfo').style.display = 'flex';
                document.getElementById('meetingName').textContent =
                    meetInfo.detectedMeeting.title || 'Google Meet';
                document.getElementById('participantCount').textContent =
                    meetInfo.detectedMeeting.participants?.length || '—';
            }
        }
    } catch (error) {
        console.error('Error checking Meet status:', error);
    }
}

// ── Toggle Recording ──
async function toggleRecording() {
    if (isRecording) {
        await stopRecording();
    } else {
        await startRecording();
    }
}

async function startRecording() {
    const btn = document.getElementById('mainActionBtn');
    btn.disabled = true;

    try {
        // Get meeting info
        const meetInfo = await chrome.storage.local.get(['detectedMeeting']);
        const meetingData = meetInfo.detectedMeeting || {};

        const response = await chrome.runtime.sendMessage({
            type: 'START_RECORDING',
            data: {
                title: meetingData.title || `Google Meet — ${new Date().toLocaleString()}`,
                participants: meetingData.participants || [],
            },
        });

        if (response?.error) {
            alert('Error: ' + response.error);
            btn.disabled = false;
            return;
        }

        isRecording = true;
        startTime = Date.now();
        startDurationTimer();
        updateUI();

    } catch (error) {
        console.error('Start recording error:', error);
        alert('Failed to start recording: ' + error.message);
    }

    btn.disabled = false;
}

async function stopRecording() {
    const btn = document.getElementById('mainActionBtn');
    btn.disabled = true;

    try {
        const response = await chrome.runtime.sendMessage({
            type: 'STOP_RECORDING',
        });

        if (response?.error) {
            alert('Error: ' + response.error);
            btn.disabled = false;
            return;
        }

        isRecording = false;
        stopDurationTimer();
        updateUI();

        // Show success and link to dashboard
        if (response.dashboardUrl) {
            const statusSection = document.getElementById('statusSection');
            statusSection.innerHTML = `
                <div style="text-align:center; padding: 10px 0;">
                    <div style="font-size: 2rem; margin-bottom: 8px;">✅</div>
                    <p style="font-size: 0.875rem; color: #34d399; font-weight: 600;">Recording saved!</p>
                    <p style="font-size: 0.8rem; color: #94a3b8; margin-top: 4px;">
                        AI is generating your meeting minutes...
                    </p>
                    <a href="${response.dashboardUrl}" target="_blank"
                       style="display:inline-block; margin-top:12px; padding:8px 16px; background:linear-gradient(135deg,#818cf8,#c084fc); color:white; border-radius:8px; text-decoration:none; font-size:0.85rem; font-weight:600;">
                        View Minutes →
                    </a>
                </div>
            `;
        }

    } catch (error) {
        console.error('Stop recording error:', error);
        alert('Failed to stop recording: ' + error.message);
    }

    btn.disabled = false;
}

// ── Update UI ──
function updateUI() {
    const btn = document.getElementById('mainActionBtn');
    const dot = document.getElementById('statusDot');
    const statusText = document.getElementById('statusText');
    const actionText = document.getElementById('actionText');
    const transcript = document.getElementById('liveTranscript');
    const meetingInfo = document.getElementById('meetingInfo');

    if (isRecording) {
        btn.classList.add('recording');
        dot?.classList.add('recording');
        if (statusText) statusText.textContent = 'Recording in progress...';
        actionText.textContent = 'Stop Recording';
        if (transcript) transcript.style.display = 'block';
        if (meetingInfo) meetingInfo.style.display = 'flex';

        // Update icon to stop
        document.getElementById('actionIcon').innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                <rect x="6" y="6" width="12" height="12" rx="1"/>
            </svg>
        `;
    } else {
        btn.classList.remove('recording');
        dot?.classList.remove('recording');
        if (statusText) statusText.textContent = 'Ready to record';
        actionText.textContent = 'Start Recording';
        if (transcript) transcript.style.display = 'none';

        // Update icon to mic
        document.getElementById('actionIcon').innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 2a3 3 0 00-3 3v7a3 3 0 006 0V5a3 3 0 00-3-3z"/>
                <path d="M19 10v2a7 7 0 01-14 0v-2"/>
                <line x1="12" y1="19" x2="12" y2="23"/>
                <line x1="8" y1="23" x2="16" y2="23"/>
            </svg>
        `;
    }
}

// ── Duration Timer ──
function startDurationTimer() {
    updateDuration();
    durationInterval = setInterval(updateDuration, 1000);
}

function stopDurationTimer() {
    if (durationInterval) {
        clearInterval(durationInterval);
        durationInterval = null;
    }
}

function updateDuration() {
    if (!startTime) return;
    const elapsed = Math.floor((Date.now() - startTime) / 1000);
    const mins = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const secs = (elapsed % 60).toString().padStart(2, '0');
    document.getElementById('recordingDuration').textContent = `${mins}:${secs}`;
}

// ── Quick Actions ──
function openDashboard() {
    chrome.tabs.create({ url: DASHBOARD_URL });
}

function openSettings() {
    chrome.runtime.openOptionsPage();
}

// ── Listen for live transcript updates ──
chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'TRANSCRIPT_UPDATE') {
        const preview = document.getElementById('transcriptPreview');
        if (preview) {
            const p = document.createElement('p');
            p.textContent = message.text;
            p.style.marginBottom = '4px';
            preview.appendChild(p);
            preview.scrollTop = preview.scrollHeight;

            // Remove placeholder
            const placeholder = preview.querySelector('.transcript-placeholder');
            if (placeholder) placeholder.remove();
        }
    }
});
