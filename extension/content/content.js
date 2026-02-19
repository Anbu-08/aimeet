/**
 * Chrome Extension — Content Script
 * Injected into Google Meet pages to detect meetings and capture audio.
 */

(function () {
    'use strict';

    const BACKEND_WS = 'ws://localhost:8000/ws/audio';
    let meetingDetected = false;
    let mediaRecorder = null;
    let audioStream = null;
    let isCapturing = false;

    // ── Detect Google Meet ──
    function detectMeeting() {
        // Check if we're in an active meeting
        const meetingIndicators = [
            '[data-meeting-title]',
            '[data-call-id]',
            '.google-material-icons:has(+ [data-tooltip*="microphone"])',
            '[data-is-muted]',
        ];

        const inMeeting = meetingIndicators.some(sel => document.querySelector(sel));

        // Also check URL
        const url = window.location.href;
        const isMeetUrl = /meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(url);

        if ((inMeeting || isMeetUrl) && !meetingDetected) {
            meetingDetected = true;
            const meetingInfo = extractMeetingInfo();
            notifyBackground(meetingInfo);
            injectRecordingUI();
        }
    }

    function extractMeetingInfo() {
        // Try to get meeting title
        const titleEl = document.querySelector('[data-meeting-title]');
        const title = titleEl?.getAttribute('data-meeting-title') || document.title || 'Google Meet';

        // Try to get participants
        const participants = [];
        const participantEls = document.querySelectorAll('[data-participant-id]');
        participantEls.forEach(el => {
            const name = el.getAttribute('aria-label') || el.textContent?.trim();
            if (name && !participants.includes(name)) {
                participants.push(name);
            }
        });

        return {
            url: window.location.href,
            title: title.replace(' - Google Meet', ''),
            participants,
        };
    }

    function notifyBackground(meetingInfo) {
        chrome.runtime.sendMessage({
            type: 'MEETING_DETECTED',
            data: meetingInfo,
        }).catch(() => { }); // Ignore if background not ready
    }

    // ── Recording UI Overlay ──
    function injectRecordingUI() {
        if (document.getElementById('aimeet-overlay')) return;

        const overlay = document.createElement('div');
        overlay.id = 'aimeet-overlay';
        overlay.innerHTML = `
            <div id="aimeet-indicator" class="aimeet-indicator" style="display:none">
                <div class="aimeet-rec-dot"></div>
                <span class="aimeet-rec-text">AIMeet Recording</span>
                <span class="aimeet-rec-timer" id="aimeet-timer">00:00</span>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    function showRecordingIndicator() {
        const indicator = document.getElementById('aimeet-indicator');
        if (indicator) indicator.style.display = 'flex';
    }

    function hideRecordingIndicator() {
        const indicator = document.getElementById('aimeet-indicator');
        if (indicator) indicator.style.display = 'none';
    }

    // ── Audio Capture ──
    async function startAudioCapture(streamId, meetingId) {
        try {
            // Get audio stream from tab
            const stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    mandatory: {
                        chromeMediaSource: 'tab',
                        chromeMediaSourceId: streamId,
                    },
                },
            });

            audioStream = stream;
            isCapturing = true;

            // Create MediaRecorder
            mediaRecorder = new MediaRecorder(stream, {
                mimeType: 'audio/webm;codecs=opus',
            });

            const chunks = [];

            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    chunks.push(event.data);

                    // Send chunk to background
                    const reader = new FileReader();
                    reader.onload = () => {
                        chrome.runtime.sendMessage({
                            type: 'AUDIO_DATA',
                            data: reader.result,
                        }).catch(() => { });
                    };
                    reader.readAsArrayBuffer(event.data);
                }
            };

            mediaRecorder.onstop = () => {
                isCapturing = false;
                hideRecordingIndicator();
                if (audioStream) {
                    audioStream.getTracks().forEach(track => track.stop());
                    audioStream = null;
                }
            };

            // Record in 10-second intervals
            mediaRecorder.start(10000);
            showRecordingIndicator();

        } catch (error) {
            console.error('AIMeet: Audio capture failed:', error);
        }
    }

    function stopAudioCapture() {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
        }
        isCapturing = false;
    }

    // ── Message Handling ──
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        switch (message.type) {
            case 'RECORDING_STARTED':
                if (message.streamId) {
                    startAudioCapture(message.streamId, message.meetingId);
                }
                showRecordingIndicator();
                sendResponse({ ok: true });
                break;

            case 'RECORDING_STOPPED':
                stopAudioCapture();
                hideRecordingIndicator();
                sendResponse({ ok: true });
                break;

            case 'TRANSCRIPT_UPDATE':
                // Could show live captions in meeting if desired
                sendResponse({ ok: true });
                break;

            default:
                sendResponse({ ok: false });
        }
    });

    // ── Initialize ──
    // Check for meeting on load and periodically
    detectMeeting();
    const meetingObserver = setInterval(() => {
        if (!meetingDetected) detectMeeting();
    }, 3000);

    // Clean up on page unload
    window.addEventListener('beforeunload', () => {
        clearInterval(meetingObserver);
        stopAudioCapture();
    });

    console.log('🎙️ AIMeet content script loaded');
})();
