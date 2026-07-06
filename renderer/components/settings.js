import { configureSyncClient, syncPing } from './syncClient.js';

export function initSettings(api, { showToast, showConfirm }, { onSettingsChange } = {}) {
  const overlay    = document.getElementById('settingsOverlay');
  const openBtn    = document.getElementById('btnSettings');
  const closeBtn   = document.getElementById('btnCloseSettings');
  const resetBtn   = document.getElementById('btnResetSettings');
  const browseBtn  = document.getElementById('btnBrowsePresets');

  let currentSettings = {};

  function openSettings() {
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    closeBtn.focus();
  }

  function closeSettings() {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
    openBtn.focus();
  }

  async function loadSettings() {
    const loaded = await api.settingsLoad();
    currentSettings = loaded && typeof loaded === 'object' ? loaded : {};
    applySettingsToForm();
    applyTheme(currentSettings.theme);
    configureSyncClient({ enabled: currentSettings.syncEnabled, auto: currentSettings.syncAuto, url: currentSettings.syncUrl, author: currentSettings.userName || '', token: currentSettings.syncPassword || '' });
    if (onSettingsChange) onSettingsChange(currentSettings);
  }

  function applySettingsToForm() {
    document.getElementById('userName').value         = currentSettings.userName         || '';
    document.getElementById('theme').value           = currentSettings.theme           || 'dark';
    document.getElementById('fontSize').value        = currentSettings.fontSize        || 'medium';
    document.getElementById('language').value        = currentSettings.language        || 'en';
    document.getElementById('defaultGamerule').checked  = currentSettings.defaultGamerule !== false;
    document.getElementById('defaultMaxPlayers').value  = currentSettings.defaultMaxPlayers  ?? 32;
    document.getElementById('defaultTimeLimit').value   = currentSettings.defaultTimeLimit   ?? 0;
    document.getElementById('defaultTimeAttack').value  = currentSettings.defaultTimeAttack  ?? 0;
    document.getElementById('defaultCommand').value     = currentSettings.defaultCommand     || '';
    document.getElementById('syncEnabled').checked      = currentSettings.syncEnabled        || false;
    document.getElementById('syncAuto').checked         = currentSettings.syncAuto           || false;
    document.getElementById('syncUrl').value            = currentSettings.syncUrl            || '';
    document.getElementById('syncPassword').value       = currentSettings.syncPassword       || '';
    document.getElementById('presetsPath').value        = currentSettings.presetsPath        || '';
    document.getElementById('debugMode').checked        = currentSettings.debugMode          || false;
    document.getElementById('autoSave').checked         = currentSettings.autoSave           !== false;
    document.getElementById('confirmDelete').checked    = currentSettings.confirmDelete      !== false;
    document.getElementById('backupCount').value        = currentSettings.backupCount        ?? 3;
  }

  function collectSettings() {
    return {
      userName:          document.getElementById('userName').value.trim(),
      theme:             document.getElementById('theme').value,
      fontSize:          document.getElementById('fontSize').value,
      language:          document.getElementById('language').value,
      defaultGamerule:   document.getElementById('defaultGamerule').checked,
      defaultMaxPlayers: parseInt(document.getElementById('defaultMaxPlayers').value) || 32,
      defaultTimeLimit:  parseInt(document.getElementById('defaultTimeLimit').value)  || 0,
      defaultTimeAttack: parseInt(document.getElementById('defaultTimeAttack').value) || 0,
      defaultCommand:    document.getElementById('defaultCommand').value,
      syncEnabled:       document.getElementById('syncEnabled').checked,
      syncAuto:          document.getElementById('syncAuto').checked,
      syncUrl:           document.getElementById('syncUrl').value.trim(),
      syncPassword:      document.getElementById('syncPassword').value,
      presetsPath:       document.getElementById('presetsPath').value,
      debugMode:         document.getElementById('debugMode').checked,
      autoSave:          document.getElementById('autoSave').checked,
      confirmDelete:     document.getElementById('confirmDelete').checked,
      backupCount:       parseInt(document.getElementById('backupCount').value) || 3
    };
  }

  async function saveSettings(silent = false) {
    const newSettings = collectSettings();
    const ok = await api.settingsSave(newSettings);
    if (ok) {
      currentSettings = newSettings;
      applyTheme(newSettings.theme);
      configureSyncClient({ enabled: newSettings.syncEnabled, auto: newSettings.syncAuto, url: newSettings.syncUrl, author: newSettings.userName || '', token: newSettings.syncPassword || '' });
      if (onSettingsChange) onSettingsChange(newSettings);
      if (!silent) showToast('Settings saved', 'success');
    } else {
      showToast('Failed to save settings', 'error');
    }
  }

  function applyTheme(theme) {
    const root = document.documentElement;
    if (theme === 'light') {
      root.style.setProperty('--bg',              '#f2f2f2');
      root.style.setProperty('--surface',         '#ffffff');
      root.style.setProperty('--surface2',        '#ececec');
      root.style.setProperty('--surface3',        '#e4e4e4');
      root.style.setProperty('--border',          '#cccccc');
      root.style.setProperty('--border-light',    '#bbbbbb');
      root.style.setProperty('--text',            '#111111');
      root.style.setProperty('--text-muted',      '#444444');
      root.style.setProperty('--text-dim',        '#888888');
      root.style.setProperty('--accent',          '#4a7c28');
      root.style.setProperty('--accent-hover',    '#5a9030');
      root.style.setProperty('--accent-dim',      '#d4edca');
      root.style.setProperty('--accent-text',     '#2a6010');
      root.style.setProperty('--editing-bg',      '#edf5e8');
      root.style.setProperty('--editing-toolbar', '#ddeedd');
      root.style.setProperty('--editing-surface', '#e8f2e4');
      root.style.setProperty('--editing-border',  '#99cc88');
    } else {
      const props = ['--bg','--surface','--surface2','--surface3','--border','--border-light',
                     '--text','--text-muted','--text-dim','--accent','--accent-hover','--accent-dim',
                     '--accent-text','--editing-bg','--editing-toolbar','--editing-surface','--editing-border'];
      props.forEach(p => root.style.removeProperty(p));
    }
  }

  function resetSettings() {
    showConfirm('Reset all settings to defaults?', async () => {
      const ok = await api.settingsReset();
      if (ok) {
        await loadSettings();
        showToast('Settings reset to defaults', 'success');
      } else {
        showToast('Failed to reset settings', 'error');
      }
    });
  }

  async function browseFolder() {
    const path = await api.browseFolder();
    if (path) {
      document.getElementById('presetsPath').value = path;
      saveSettings(true);
    }
  }

  // Settings overlay open/close
  openBtn.addEventListener('click', openSettings);
  closeBtn.addEventListener('click', closeSettings);

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeSettings();
  });

  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettings();
  });

  // Auto-save on change
  overlay.querySelectorAll('input, select').forEach(el => {
    el.addEventListener('change', () => saveSettings(true));
  });

  resetBtn.addEventListener('click', resetSettings);
  browseBtn.addEventListener('click', browseFolder);

  const pingBtn = document.getElementById('btnPingServer');
  pingBtn.addEventListener('click', async () => {
    const url = document.getElementById('syncUrl').value.trim();
    if (!url) { showToast('Enter a server URL first', 'info'); return; }
    configureSyncClient({ enabled: true, url });
    pingBtn.disabled = true;
    const ok = await syncPing();
    pingBtn.disabled = false;
    showToast(ok ? 'Server reachable ✓' : 'Cannot reach server', ok ? 'success' : 'error');
  });

  // Initialize
  const ready = loadSettings();

  return { openSettings, closeSettings, getSettings: () => currentSettings, ready };
}
