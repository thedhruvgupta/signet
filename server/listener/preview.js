'use strict';

const tokenPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.[A-Za-z0-9_-]{43}$/;
const token = window.location.hash.slice(1);
const title = document.querySelector('#album-title');
const artist = document.querySelector('#artist');
const session = document.querySelector('#session');
const remaining = document.querySelector('#remaining');
const expires = document.querySelector('#expires');
const startNote = document.querySelector('#start-note');
const activeNote = document.querySelector('#active-note');
const timeLeft = document.querySelector('#time-left');
const start = document.querySelector('#start');
const finish = document.querySelector('#finish');
const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const tracks = document.querySelector('#tracks');
const trackCount = document.querySelector('#track-count');
const trackList = document.querySelector('#track-list');
const player = document.querySelector('#player');
const nowPlaying = document.querySelector('#now-playing');
const audio = document.querySelector('#audio');
const next = document.querySelector('#next');
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

let preview;
let requestPending = false;
let needsReadback = false;
let selected = -1;
let countdown;
let trackButtons = [];

function sessionIsActive() {
  return preview?.activeUntil > Date.now();
}

function renderControls() {
  const active = sessionIsActive();
  const canStart = preview && !active && preview.remaining > 0 && preview.expiresAt > Date.now();
  start.hidden = !canStart;
  startNote.hidden = !canStart;
  start.disabled = requestPending || needsReadback;
  finish.hidden = !active;
  finish.disabled = requestPending || needsReadback;
  activeNote.hidden = !active;
  retry.disabled = requestPending;
  trackButtons.forEach(({ button }) => {
    button.disabled = !active || requestPending || needsReadback;
  });
  next.disabled = !active || requestPending || needsReadback || selected >= trackButtons.length - 1;
}

function stopAudio() {
  selected = -1;
  if (audio.hasAttribute('src')) {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  player.hidden = true;
  renderTrackSelection();
}

function renderTrackSelection() {
  trackButtons.forEach(({ button, state }, index) => {
    if (index === selected) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    state.textContent = index === selected ? 'Selected' : '';
  });
  renderControls();
}

function tick() {
  if (!preview) return;
  const now = Date.now();
  const linkExpired = preview.expiresAt <= now;
  if ((preview.activeUntil !== null && preview.activeUntil <= now) || linkExpired) {
    const playing = preview.activeUntil !== null;
    const focusLost = player.contains(document.activeElement) || document.activeElement === finish
      || document.activeElement === start || trackList.contains(document.activeElement);
    preview.activeUntil = null;
    stopAudio();
    if (focusLost) (start.hidden ? title : start).focus();
    if (linkExpired) status.textContent = 'This link has expired.';
    else if (playing) status.textContent = 'Your listen ended.';
  }
  if (preview.activeUntil === null) return;
  const seconds = Math.ceil((preview.activeUntil - now) / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
  const remainder = String(seconds % 60).padStart(2, '0');
  timeLeft.textContent = hours > 0 ? hours + ':' + minutes + ':' + remainder : minutes + ':' + remainder;
}

function scheduleCountdown() {
  window.clearTimeout(countdown);
  if (!preview) return;
  tick();
  const now = Date.now();
  const deadline = preview.activeUntil ?? preview.expiresAt;
  if (deadline <= now) return;
  // Recheck the absolute deadline after throttling or when returning to the tab.
  countdown = window.setTimeout(scheduleCountdown, Math.min(preview.activeUntil === null ? 2_147_483_647 : 1000, deadline - now));
}

function playTrack(index) {
  if (!sessionIsActive()) {
    tick();
    return;
  }
  if (requestPending || needsReadback) return;
  const track = preview.tracks[index];
  if (!track) return;
  status.textContent = '';
  if (selected !== index || audio.error) {
    selected = index;
    audio.src = '/media/' + encodeURIComponent(preview.id) + '/' + encodeURIComponent(track.id);
    nowPlaying.textContent = track.title;
    audio.setAttribute('aria-label', 'Playback for ' + track.title);
  }
  player.hidden = false;
  renderTrackSelection();
  audio.play().catch(error => {
    if (selected !== index || !sessionIsActive() || error.name === 'AbortError') return;
    status.textContent = error.name === 'NotAllowedError'
      ? 'Press Play in the audio controls.'
      : 'This track could not play. Select it to try again.';
  });
}

function renderAlbum() {
  title.textContent = preview.title;
  artist.textContent = preview.artist;
  artist.hidden = false;
  document.title = preview.title + ' | Signet album preview';
  remaining.textContent = preview.remaining + (preview.remaining === 1 ? ' listen left' : ' listens left');
  const expiration = new Date(preview.expiresAt);
  expires.dateTime = expiration.toISOString();
  expires.textContent = dateFormat.format(expiration);
  const count = preview.tracks.length;
  trackCount.textContent = count + (count === 1 ? ' track' : ' tracks');
  trackButtons = preview.tracks.map((track, index) => {
    const item = document.createElement('li');
    const button = document.createElement('button');
    const number = document.createElement('span');
    const label = document.createElement('span');
    const state = document.createElement('span');
    item.className = 'track-list-item';
    button.type = 'button';
    button.className = 'track-button';
    button.setAttribute('aria-label', 'Play track ' + (index + 1) + ', ' + track.title);
    number.className = 'track-number';
    number.setAttribute('aria-hidden', 'true');
    number.textContent = String(index + 1).padStart(2, '0');
    label.className = 'track-title';
    label.dir = 'auto';
    label.textContent = track.title;
    state.className = 'track-state';
    button.append(number, label, state);
    button.addEventListener('click', () => {
      playTrack(index);
      if (!player.hidden) audio.focus();
    });
    item.append(button);
    return { item, button, state };
  });
  trackList.replaceChildren(...trackButtons.map(({ item }) => item));
  session.hidden = false;
  tracks.hidden = false;
  renderTrackSelection();
  scheduleCountdown();
}

async function updatePreview(action) {
  if (requestPending) return;
  requestPending = true;
  status.textContent = {
    view: 'Checking your preview link…',
    start: 'Starting your listen…',
    finish: 'Ending your listen…',
  }[action];
  if (action === 'finish') stopAudio();
  renderControls();

  let updated = false;
  try {
    const response = await fetch('/preview/' + action, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action === 'finish' ? { token, session: preview?.session } : { token }),
    });
    const data = await response.json();
    if (!response.ok) {
      status.textContent = typeof data?.error === 'string' ? data.error : 'The preview service could not finish that request.';
      const terminal = response.status === 404 || response.status === 410;
      if (terminal) {
        preview = undefined;
        stopAudio();
        session.hidden = true;
        tracks.hidden = true;
        scheduleCountdown();
      }
      needsReadback = terminal || action === 'view' || response.status === 409 || response.status >= 500;
      if (needsReadback && !terminal) status.textContent += ' Check the link again before continuing.';
      retry.hidden = !needsReadback || response.status === 404 || (terminal && action === 'view');
      return;
    }
    preview = data;
    needsReadback = false;
    retry.hidden = true;
    if (!sessionIsActive()) stopAudio();
    status.textContent = action === 'finish' ? 'Your listen ended.' : '';
    renderAlbum();
    updated = true;
  } catch {
    status.textContent = 'Could not reach the preview service. Check the link again before continuing.';
    needsReadback = true;
    retry.hidden = false;
  } finally {
    requestPending = false;
    renderControls();
    if (updated && action === 'start') {
      (trackButtons[0]?.button ?? title).focus();
    } else if (updated && action === 'finish') {
      (start.hidden ? title : start).focus();
    }
  }
}

start.addEventListener('click', () => {
  tick();
  if (!start.hidden && !start.disabled) void updatePreview('start');
});
finish.addEventListener('click', () => {
  if (sessionIsActive()) void updatePreview('finish');
});
retry.addEventListener('click', () => void updatePreview('view'));
next.addEventListener('click', () => playTrack(selected + 1));
audio.addEventListener('ended', () => {
  if (selected < 0) return;
  if (!sessionIsActive()) {
    tick();
    return;
  }
  if (selected === preview.tracks.length - 1) void updatePreview('finish');
  else playTrack(selected + 1);
});
audio.addEventListener('play', tick);
audio.addEventListener('timeupdate', tick);
audio.addEventListener('error', () => {
  if (selected >= 0 && sessionIsActive()) {
    status.textContent = 'This track could not play. Select it to try again.';
  }
});
window.addEventListener('hashchange', () => window.location.reload());
window.addEventListener('pageshow', scheduleCountdown);
document.addEventListener('visibilitychange', scheduleCountdown);

if (tokenPattern.test(token)) {
  void updatePreview('view');
} else {
  status.textContent = token ? 'This preview link is invalid.' : 'Open the preview link you received to listen.';
}
