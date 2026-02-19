/**
 * AI Meeting Minutes — Frontend Application Logic
 * Handles meeting CRUD, transcript upload, and minutes display.
 */

const API_BASE = 'http://localhost:8000/api';

// ── State ──
let meetings = [];

// ── Initialize ──
document.addEventListener('DOMContentLoaded', () => {
    loadMeetings();
    setupFileUpload();
});

// ── API Helpers ──
async function apiRequest(endpoint, options = {}) {
    try {
        const url = `${API_BASE}${endpoint}`;
        const config = {
            headers: { 'Content-Type': 'application/json' },
            ...options,
        };

        // Don't override Content-Type for FormData
        if (options.body instanceof FormData) {
            delete config.headers['Content-Type'];
        }

        const response = await fetch(url, config);

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || `HTTP ${response.status}`);
        }

        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// ── Meetings ──
async function loadMeetings() {
    try {
        const data = await apiRequest('/meetings/');
        meetings = data.meetings || [];
        renderMeetings();
        updateStats();
    } catch (error) {
        // If backend is not running, show empty state
        meetings = [];
        renderMeetings();
        showToast('Backend not connected. Start the server to begin.', 'info');
    }
}

function renderMeetings() {
    const grid = document.getElementById('meetingsGrid');
    const emptyState = document.getElementById('emptyState');

    if (meetings.length === 0) {
        grid.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }

    emptyState.style.display = 'none';
    grid.style.display = 'grid';

    grid.innerHTML = meetings.map((meeting, index) => {
        const date = meeting.start_time
            ? new Date(meeting.start_time).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : 'Unknown date';

        const duration = meeting.duration_seconds
            ? formatDuration(parseInt(meeting.duration_seconds))
            : '--:--';

        const participants = meeting.participants?.length || 0;
        const statusClass = `status-${meeting.status}`;
        const statusLabel = meeting.status
            ? meeting.status.charAt(0).toUpperCase() + meeting.status.slice(1)
            : 'Unknown';

        return `
            <div class="meeting-card" style="animation-delay: ${index * 0.05}s" onclick="viewMeeting('${meeting.id}')">
                <div class="meeting-card-content">
                    <div class="meeting-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                            <rect x="2" y="3" width="20" height="14" rx="2"/>
                            <path d="M8 21h8M12 17v4"/>
                        </svg>
                    </div>
                    <div class="meeting-info">
                        <div class="meeting-title">${escapeHtml(meeting.title)}</div>
                        <div class="meeting-meta">
                            <span class="meeting-meta-item">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                                ${date}
                            </span>
                            <span class="meeting-meta-item">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                                ${duration}
                            </span>
                            <span class="meeting-meta-item">
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"/></svg>
                                ${participants} participant${participants !== 1 ? 's' : ''}
                            </span>
                        </div>
                    </div>
                </div>
                <div class="meeting-card-actions">
                    <span class="status-badge ${statusClass}">${statusLabel}</span>
                    ${meeting.status === 'completed' ? `
                        <button class="btn btn-sm btn-success" onclick="event.stopPropagation(); viewMinutes('${meeting.id}')">
                            View Minutes
                        </button>
                    ` : ''}
                    <button class="btn-icon" onclick="event.stopPropagation(); deleteMeeting('${meeting.id}')" title="Delete">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/></svg>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function updateStats() {
    document.getElementById('totalMeetings').textContent = meetings.length;
    const completedCount = meetings.filter(m => m.status === 'completed').length;
    document.getElementById('totalMinutes').textContent = completedCount;
}

async function startNewMeeting() {
    const title = `Meeting — ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;

    try {
        const data = await apiRequest('/meetings/start', {
            method: 'POST',
            body: JSON.stringify({ title, participants: [] }),
        });
        showToast('Meeting started! Use the Chrome extension to capture audio.', 'success');
        loadMeetings();
    } catch (error) {
        showToast('Failed to start meeting: ' + error.message, 'error');
    }
}

async function deleteMeeting(id) {
    if (!confirm('Delete this meeting and all its data?')) return;

    try {
        await apiRequest(`/meetings/${id}`, { method: 'DELETE' });
        showToast('Meeting deleted', 'success');
        loadMeetings();
    } catch (error) {
        showToast('Failed to delete: ' + error.message, 'error');
    }
}

// ── View Meeting / Minutes ──
async function viewMeeting(id) {
    window.location.href = `/meeting/${id}`;
}

async function viewMinutes(id) {
    window.location.href = `/meeting/${id}`;
}

// ── Upload Modal ──
function showUploadModal() {
    document.getElementById('uploadModal').style.display = 'flex';
    document.getElementById('meetingTitle').focus();
}

function closeUploadModal() {
    document.getElementById('uploadModal').style.display = 'none';
    // Reset form
    document.getElementById('meetingTitle').value = '';
    document.getElementById('participants').value = '';
    document.getElementById('transcriptText').value = '';
    document.getElementById('fileName').textContent = '';
    document.getElementById('audioFile').value = '';
}

function setupFileUpload() {
    const fileArea = document.getElementById('fileUploadArea');
    const fileInput = document.getElementById('audioFile');

    fileArea.addEventListener('click', () => fileInput.click());
    fileArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileArea.classList.add('dragover');
    });
    fileArea.addEventListener('dragleave', () => {
        fileArea.classList.remove('dragover');
    });
    fileArea.addEventListener('drop', (e) => {
        e.preventDefault();
        fileArea.classList.remove('dragover');
        if (e.dataTransfer.files.length) {
            fileInput.files = e.dataTransfer.files;
            document.getElementById('fileName').textContent = e.dataTransfer.files[0].name;
        }
    });
    fileInput.addEventListener('change', () => {
        if (fileInput.files.length) {
            document.getElementById('fileName').textContent = fileInput.files[0].name;
        }
    });
}

// ── Process Transcript ──
async function processTranscript() {
    const title = document.getElementById('meetingTitle').value.trim() || 'Untitled Meeting';
    const participantsRaw = document.getElementById('participants').value.trim();
    const transcriptText = document.getElementById('transcriptText').value.trim();
    const audioFile = document.getElementById('audioFile').files[0];

    if (!transcriptText && !audioFile) {
        showToast('Please paste a transcript or upload an audio file.', 'error');
        return;
    }

    const participants = participantsRaw
        ? participantsRaw.split(',').map(p => p.trim()).filter(Boolean)
        : [];

    closeUploadModal();
    showLoading();

    try {
        // Step 1: Create meeting
        updateLoadingStep(1);
        const meetingData = await apiRequest('/meetings/start', {
            method: 'POST',
            body: JSON.stringify({ title, participants }),
        });

        const meetingId = meetingData.meeting.id;

        // Stop the meeting immediately (it's a transcript upload, not live)
        await apiRequest(`/meetings/${meetingId}/stop`, { method: 'POST' });

        // Step 2: Process transcript or audio
        updateLoadingStep(2);

        if (transcriptText) {
            // Upload text transcript
            const formData = new FormData();
            formData.append('transcript', transcriptText);

            await apiRequest(`/transcription/${meetingId}/upload-text`, {
                method: 'POST',
                body: formData,
            });
        } else if (audioFile) {
            // Upload audio file
            const formData = new FormData();
            formData.append('audio', audioFile);

            await apiRequest(`/transcription/${meetingId}/upload-audio`, {
                method: 'POST',
                body: formData,
            });
        }

        // Step 3: Done!
        updateLoadingStep(3);
        await sleep(500);

        hideLoading();
        showToast('Meeting minutes generated successfully! 🎉', 'success');
        loadMeetings();

        // Navigate to meeting details
        setTimeout(() => viewMinutes(meetingId), 1000);

    } catch (error) {
        hideLoading();
        showToast('Error: ' + error.message, 'error');
    }
}

// ── Loading ──
function showLoading() {
    document.getElementById('loadingOverlay').style.display = 'flex';
}

function hideLoading() {
    document.getElementById('loadingOverlay').style.display = 'none';
    // Reset steps
    document.querySelectorAll('.loading-step').forEach(s => {
        s.classList.remove('active', 'done');
    });
}

function updateLoadingStep(step) {
    for (let i = 1; i <= 3; i++) {
        const el = document.getElementById(`step${i}`);
        if (i < step) {
            el.classList.remove('active');
            el.classList.add('done');
            el.querySelector('.step-icon').textContent = '✅';
        } else if (i === step) {
            el.classList.add('active');
            el.classList.remove('done');
        }
    }
}

// ── Toast Notifications ──
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const icons = {
        success: '✅',
        error: '❌',
        info: 'ℹ️',
    };

    toast.innerHTML = `
        <span>${icons[type] || 'ℹ️'}</span>
        <span style="flex:1">${escapeHtml(message)}</span>
        <button class="btn-icon" onclick="this.parentElement.remove()" style="flex-shrink:0">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
    `;

    container.appendChild(toast);

    // Auto-remove after 5s
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(40px)';
        toast.style.transition = 'all 0.3s ease';
        setTimeout(() => toast.remove(), 300);
    }, 5000);
}

// ── Utilities ──
function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

function formatDuration(seconds) {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
