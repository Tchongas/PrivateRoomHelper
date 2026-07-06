import { isSyncEnabled, syncGetAllPresets, syncPushPreset, syncPing } from './syncClient.js';

export function initPresetList(api, onSelectInitial, { showToast } = {}) {
  const listEl   = document.getElementById('presetList');
  const newBtn   = document.getElementById('btnNew');
  const syncBar  = document.getElementById('syncBar');
  const dot      = document.getElementById('syncStatusDot');
  const pullBtn  = document.getElementById('btnPullAll');
  const pushBtn  = document.getElementById('btnPushAll');
  let current    = null;
  let onSelect   = onSelectInitial || (() => {});

  function setOnSelect(fn) { onSelect = fn; }

  function render(items) {
    listEl.innerHTML = '';
    items.forEach(name => {
      const li = document.createElement('li');
      li.textContent = name;
      li.dataset.name = name;
      li.setAttribute('aria-label', `Select preset ${name}`);
      li.addEventListener('click', () => select(name));
      listEl.appendChild(li);
    });
    highlightCurrent();
  }

  function highlightCurrent() {
    Array.from(listEl.children).forEach(li =>
      li.classList.toggle('selected', li.dataset.name === current)
    );
  }

  function select(name) {
    current = name;
    highlightCurrent();
    onSelect(name);
  }

  async function load() {
    const names = await api.presetsList();
    render(names || []);
  }

  // ── Sync bar ───────────────────────────────────────────────────────────────
  function setWorking(busy) {
    pullBtn.disabled = busy;
    pushBtn.disabled = busy;
    dot.className = 'sync-dot' + (busy ? ' working' : '');
  }

  function setStatus(ok) {
    dot.className = 'sync-dot ' + (ok ? 'ok' : 'error');
  }

  function setSyncEnabled(enabled) {
    syncBar.classList.toggle('hidden', !enabled);
    if (enabled) pingStatus();
  }

  async function pingStatus() {
    setWorking(false);
    const ok = await syncPing();
    setStatus(ok);
  }

  // Pull: fetch all presets from server and write locally
  pullBtn.addEventListener('click', async () => {
    setWorking(true);
    try {
      const all = await syncGetAllPresets();
      const names = Object.keys(all);
      for (const name of names) {
        await api.presetsWrite(name, all[name]);
      }
      await load();
      setStatus(true);
      showToast && showToast(`Pulled ${names.length} preset${names.length !== 1 ? 's' : ''}`, 'success');
    } catch (e) {
      setStatus(false);
      showToast && showToast('Pull failed: ' + (e.message || 'server error'), 'error');
    } finally {
      setWorking(false);
    }
  });

  // Push: read all local presets and send to server
  pushBtn.addEventListener('click', async () => {
    setWorking(true);
    try {
      const names = await api.presetsList();
      let pushed = 0;
      for (const name of names) {
        const data = await api.presetsRead(name);
        if (data) {
          const res = await syncPushPreset(name, data);
          if (res && res._syncedAt) await api.presetsWrite(name, { ...data, _syncedAt: res._syncedAt }).catch(() => {});
          pushed++;
        }
      }
      setStatus(true);
      showToast && showToast(`Pushed ${pushed} preset${pushed !== 1 ? 's' : ''}`, 'success');
    } catch (e) {
      setStatus(false);
      showToast && showToast('Push failed: ' + (e.message || 'server error'), 'error');
    } finally {
      setWorking(false);
    }
  });

  newBtn.addEventListener('click', () => {
    current = null;
    highlightCurrent();
    onSelect(null);
  });

  load();
  return { select, load, setOnSelect, setSyncEnabled };
}
