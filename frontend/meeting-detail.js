/**
 * Meeting Detail Page — JavaScript
 * Loads and displays meeting details, minutes, transcript, and action items.
 */

const MEETING_API = 'http://localhost:8000/api';
let currentMeeting = null;
let currentMinutes = null;
let currentTranscript = null;

// ── Initialize ──
document.addEventListener('DOMContentLoaded', () => {
    const meetingId = getMeetingIdFromUrl();
    if (meetingId) {
        loadMeetingDetails(meetingId);
    } else {
        showToast('No meeting ID found in URL', 'error');
    }
});

function getMeetingIdFromUrl() {
    const path = window.location.pathname;
    const parts = path.split('/');
    return parts[parts.length - 1];
}

// ── Load Meeting Data ──
async function loadMeetingDetails(meetingId) {
    try {
        // Load meeting info
        const meetingData = await apiRequest(`/meetings/${meetingId}`);
        currentMeeting = meetingData.meeting;
        renderMeetingHeader(currentMeeting);

        // Load minutes
        try {
            const minutesData = await apiRequest(`/minutes/${meetingId}`);
            currentMinutes = minutesData.minutes;
            renderMinutes(currentMinutes);
            renderActionItems(currentMinutes);
        } catch (e) {
            document.getElementById('minutesContent').innerHTML = `
                <div class="empty-state" style="padding: 40px">
                    <h3>Minutes not yet generated</h3>
                    <p>Upload a transcript or audio to generate meeting minutes.</p>
                </div>
            `;
        }

        // Load transcript
        try {
            const transcriptData = await apiRequest(`/transcription/${meetingId}/transcript`);
            currentTranscript = transcriptData;
            renderTranscript(transcriptData);
        } catch (e) {
            document.getElementById('transcriptContent').innerHTML = `
                <div class="empty-state" style="padding: 40px">
                    <h3>No transcript available</h3>
                    <p>The transcript will appear here after audio processing.</p>
                </div>
            `;
        }

    } catch (error) {
        showToast('Failed to load meeting: ' + error.message, 'error');
    }
}

// ── Render Meeting Header ──
function renderMeetingHeader(meeting) {
    document.getElementById('meetingTitleDisplay').textContent = meeting.title;
    document.title = `${meeting.title} — AIMeet`;

    const date = meeting.start_time
        ? new Date(meeting.start_time).toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
        : 'Unknown date';

    const duration = meeting.duration_seconds
        ? formatDuration(parseInt(meeting.duration_seconds))
        : 'Unknown';

    const participants = meeting.participants?.join(', ') || 'No participants listed';
    const statusLabel = meeting.status ? meeting.status.charAt(0).toUpperCase() + meeting.status.slice(1) : '';

    document.getElementById('meetingMeta').innerHTML = `
        <span class="meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
            ${date}
        </span>
        <span class="meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
            ${duration}
        </span>
        <span class="meta-item">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
            ${participants}
        </span>
        <span class="status-badge status-${meeting.status}">${statusLabel}</span>
    `;
}

// ── Render Minutes ──
function renderMinutes(minutes) {
    const container = document.getElementById('minutesContent');

    const keyPointsHtml = (minutes.key_points || []).length > 0
        ? `<ul class="minutes-list">${minutes.key_points.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ul>`
        : '<p style="color: var(--color-text-muted)">No key points recorded.</p>';

    const decisionsHtml = (minutes.decisions || []).length > 0
        ? `<ul class="minutes-list">${minutes.decisions.map(d => `<li>${escapeHtml(d)}</li>`).join('')}</ul>`
        : '<p style="color: var(--color-text-muted)">No decisions recorded.</p>';

    const followUpsHtml = (minutes.follow_ups || []).length > 0
        ? `<ul class="minutes-list">${minutes.follow_ups.map(f => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
        : '<p style="color: var(--color-text-muted)">No follow-up items.</p>';

    container.innerHTML = `
        <div class="minutes-section">
            <h3 class="minutes-section-title">📋 Summary</h3>
            <p class="minutes-summary">${escapeHtml(minutes.summary || 'No summary available.')}</p>
        </div>

        <hr class="minutes-divider">

        <div class="minutes-section">
            <h3 class="minutes-section-title">🔑 Key Discussion Points</h3>
            ${keyPointsHtml}
        </div>

        <hr class="minutes-divider">

        <div class="minutes-section">
            <h3 class="minutes-section-title">✅ Decisions Made</h3>
            ${decisionsHtml}
        </div>

        <hr class="minutes-divider">

        <div class="minutes-section">
            <h3 class="minutes-section-title">📌 Follow-up Items</h3>
            ${followUpsHtml}
        </div>

        <hr class="minutes-divider">

        <div style="text-align: center; padding: var(--space-md); color: var(--color-text-muted); font-size: 0.8rem;">
            Generated on ${minutes.generated_at ? new Date(minutes.generated_at).toLocaleString() : 'Unknown'} by AI Meeting Minutes Assistant
        </div>
    `;
}

// ── Render Transcript ──
function renderTranscript(data) {
    const container = document.getElementById('transcriptContent');
    const segments = data.segments || [];

    if (segments.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 40px">
                <h3>No transcript segments</h3>
                <p>The transcript will appear here after processing.</p>
            </div>
        `;
        return;
    }

    // Assign colors to speakers
    const speakers = [...new Set(segments.map(s => s.speaker))];
    const speakerColors = ['#818cf8', '#c084fc', '#f0abfc', '#60a5fa', '#34d399', '#fbbf24'];

    container.innerHTML = segments.map((seg, i) => {
        const colorIndex = speakers.indexOf(seg.speaker) % speakerColors.length;
        const color = speakerColors[colorIndex];
        const time = formatTimestamp(seg.timestamp_start);

        return `
            <div class="transcript-segment" style="animation-delay: ${i * 0.03}s">
                <div class="transcript-speaker">
                    <span class="speaker-name" style="color: ${color}; background: ${color}15; border: 1px solid ${color}30">
                        ${escapeHtml(seg.speaker)}
                    </span>
                    <div class="transcript-time">${time}</div>
                </div>
                <div class="transcript-text">${escapeHtml(seg.text)}</div>
            </div>
        `;
    }).join('');
}

// ── Render Action Items ──
function renderActionItems(minutes) {
    const container = document.getElementById('actionsContent');
    const items = minutes.action_items || [];

    if (items.length === 0) {
        container.innerHTML = `
            <div class="empty-state" style="padding: 40px">
                <h3>No action items</h3>
                <p>No action items were identified in this meeting.</p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="action-items-grid">
            ${items.map((item, i) => {
        const isObj = typeof item === 'object';
        const task = isObj ? item.task : item;
        const assignee = isObj ? item.assignee || 'Unassigned' : 'Unassigned';
        const deadline = isObj ? item.deadline || 'Not specified' : 'Not specified';
        const priority = isObj ? item.priority || 'medium' : 'medium';

        return `
                    <div class="action-item-card" style="animation: fadeInUp 0.3s ease ${i * 0.05}s both">
                        <div class="action-item-priority priority-${priority}"></div>
                        <div class="action-item-content">
                            <div class="action-item-task">${escapeHtml(task)}</div>
                            <div class="action-item-meta">
                                <span>👤 ${escapeHtml(assignee)}</span>
                                <span>📅 ${escapeHtml(deadline)}</span>
                                <span style="text-transform: capitalize">
                                    ${priority === 'high' ? '🔴' : priority === 'low' ? '🟢' : '🟡'} ${priority}
                                </span>
                            </div>
                        </div>
                    </div>
                `;
    }).join('')}
        </div>
    `;
}

// ── Tab Switching ──
function switchTab(tabName) {
    // Update tab buttons
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector(`.tab[data-tab="${tabName}"]`).classList.add('active');

    // Update tab panes
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`${tabName}Pane`).classList.add('active');
}

// ── Regenerate Minutes ──
async function regenerateMinutes() {
    if (!currentMeeting) return;

    const confirmed = confirm('Regenerate meeting minutes with AI? This will replace the current minutes.');
    if (!confirmed) return;

    try {
        showToast('Regenerating minutes...', 'info');
        const result = await apiRequest(`/minutes/${currentMeeting.id}/regenerate`, {
            method: 'POST',
        });

        if (result.minutes) {
            currentMinutes = result.minutes;
            renderMinutes(result.minutes);
            renderActionItems(result.minutes);
            showToast('Minutes regenerated successfully! 🎉', 'success');
        }
    } catch (error) {
        showToast('Failed to regenerate: ' + error.message, 'error');
    }
}

// ── Export Minutes ──
function exportMinutes() {
    if (!currentMinutes) {
        showToast('No minutes to export', 'error');
        return;
    }

    const markdown = currentMinutes.raw_markdown || generateMarkdown();

    // Create downloadable file
    const blob = new Blob([markdown], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentMeeting?.title || 'meeting'}-minutes.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Minutes exported as Markdown! 📄', 'success');
}

function generateMarkdown() {
    let md = `# Meeting Minutes: ${currentMeeting?.title || 'Meeting'}\n\n`;
    md += `## Summary\n${currentMinutes.summary}\n\n`;

    if (currentMinutes.key_points?.length) {
        md += `## Key Points\n`;
        currentMinutes.key_points.forEach(p => md += `- ${p}\n`);
        md += '\n';
    }

    if (currentMinutes.decisions?.length) {
        md += `## Decisions\n`;
        currentMinutes.decisions.forEach((d, i) => md += `${i + 1}. ${d}\n`);
        md += '\n';
    }

    if (currentMinutes.action_items?.length) {
        md += `## Action Items\n`;
        currentMinutes.action_items.forEach(item => {
            if (typeof item === 'object') {
                md += `- **${item.task}** — ${item.assignee || 'Unassigned'} (${item.deadline || 'No deadline'})\n`;
            } else {
                md += `- ${item}\n`;
            }
        });
    }

    return md;
}

// ── Utilities ──
function formatTimestamp(seconds) {
    if (!seconds && seconds !== 0) return '';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}
