import { initPresetList }   from './components/presetList.js';
import { initPresetEditor } from './components/presetEditor.js';
import { initSettings }     from './components/settings.js';
import { initServerTab }    from './components/serverTab.js';

const api = window.api;

// ── Toast ──────────────────────────────────────────────────────────────────
const toastContainer = document.getElementById('toastContainer');

function showToast(message, type = 'info', duration = 2800) {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add('removing');
    el.addEventListener('animationend', () => el.remove(), { once: true });
  }, duration);
}

// ── Confirm Dialog ─────────────────────────────────────────────────────────
const confirmOverlay = document.getElementById('confirmOverlay');
const confirmMsg     = document.getElementById('confirmTitle');
const confirmOk      = document.getElementById('confirmOk');
const confirmCancel  = document.getElementById('confirmCancel');

function showConfirm(message, onConfirm) {
  confirmMsg.textContent = message;
  confirmOverlay.classList.remove('hidden');
  confirmOverlay.setAttribute('aria-hidden', 'false');
  confirmOk.focus();

  function cleanup() {
    confirmOverlay.classList.add('hidden');
    confirmOverlay.setAttribute('aria-hidden', 'true');
    confirmOk.removeEventListener('click', handleOk);
    confirmCancel.removeEventListener('click', handleCancel);
    confirmOverlay.removeEventListener('keydown', handleKey);
  }

  function handleOk()     { cleanup(); onConfirm(); }
  function handleCancel() { cleanup(); }
  function handleKey(e)   { if (e.key === 'Escape') cleanup(); }

  confirmOk.addEventListener('click', handleOk, { once: true });
  confirmCancel.addEventListener('click', handleCancel, { once: true });
  confirmOverlay.addEventListener('keydown', handleKey);
}

const ui = { showToast, showConfirm };

// ── Init ───────────────────────────────────────────────────────────────────
const list     = initPresetList(api, null, ui);
const settings = initSettings(api, ui, { onSettingsChange: (s) => list.setSyncEnabled(s.syncEnabled && !!s.syncUrl) });
const editor   = initPresetEditor(api, ui, list, () => settings.getSettings());
const _server  = initServerTab(api, ui, () => settings.getSettings());
list.setOnSelect((name) => editor.loadPreset(name));

// Apply defaults on startup (wait for settings to load first)
settings.ready.then(() => {
  editor.loadPreset(null);
  const s = settings.getSettings();
  list.setSyncEnabled(s.syncEnabled && !!s.syncUrl);
});
