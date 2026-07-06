import { isSyncEnabled, syncGetAllPresets, syncGetHistory, syncPing } from './syncClient.js';

export function initServerTab(api, { showToast }, getSettings) {
  const overlay      = document.getElementById('serverTabOverlay');
  const openBtn      = document.getElementById('btnServerTab');
  const closeBtn     = document.getElementById('btnCloseServerTab');
  const refreshBtn   = document.getElementById('btnRefreshServer');
  const statusEl     = document.getElementById('serverPanelStatus');
  const presetListEl = document.getElementById('serverPresetList');
  const feedEl       = document.getElementById('serverActivityFeed');

  // ── Open / Close ──────────────────────────────────────────────────────────
  openBtn.addEventListener('click', () => {
    overlay.classList.remove('hidden');
    overlay.setAttribute('aria-hidden', 'false');
    refresh();
  });

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

  function close() {
    overlay.classList.add('hidden');
    overlay.setAttribute('aria-hidden', 'true');
  }

  // ── Status helper ─────────────────────────────────────────────────────────
  function setStatus(text, ok) {
    statusEl.textContent = text;
    statusEl.className = 'server-panel-status ' + (ok === true ? 'ok' : ok === false ? 'error' : '');
  }

  // ── Refresh ───────────────────────────────────────────────────────────────
  refreshBtn.addEventListener('click', refresh);

  async function refresh() {
    if (!isSyncEnabled()) {
      setStatus('Sync not enabled', false);
      presetListEl.innerHTML = '<li class="server-empty">Enable sync in Settings first.</li>';
      feedEl.innerHTML = '';
      return;
    }

    refreshBtn.disabled = true;
    setStatus('Connecting…', null);

    try {
      const [serverPresets, history, localNames] = await Promise.all([
        syncGetAllPresets(),
        syncGetHistory(),
        api.presetsList()
      ]);

      const localSet = new Set(localNames || []);
      const count = Object.keys(serverPresets).length;
      setStatus(`Connected · ${count} preset${count !== 1 ? 's' : ''}`, true);
      renderPresets(serverPresets, localSet, localNames);
      renderFeed(history);
    } catch (e) {
      setStatus('Cannot reach server', false);
      presetListEl.innerHTML = '<li class="server-empty">Failed to load presets.</li>';
      feedEl.innerHTML = '<li class="server-empty">Failed to load activity.</li>';
    } finally {
      refreshBtn.disabled = false;
    }
  }

  // ── Preset list with conflict badges + collapsible detail ────────────────
  async function renderPresets(serverPresets, localSet, localNames) {
    presetListEl.innerHTML = '';

    if (!Object.keys(serverPresets).length) {
      presetListEl.innerHTML = '<li class="server-empty">No presets on server.</li>';
      return;
    }

    const localData = {};
    for (const name of (localNames || [])) {
      try { localData[name] = await api.presetsRead(name); } catch {}
    }

    for (const [name, serverData] of Object.entries(serverPresets)) {
      const li = document.createElement('li');
      li.className = 'server-preset-item';

      const hasLocal = localSet.has(name);
      const conflict = hasLocal && localData[name] &&
        (localData[name]._syncedAt !== serverData._syncedAt);

      const badge = conflict
        ? '<span class="conflict-badge" title="Local and server versions differ">!</span>'
        : hasLocal
          ? '<span class="synced-badge" title="In sync">✓</span>'
          : '<span class="server-only-badge" title="Only on server">S</span>';

      const author   = serverData.author || '—';
      const syncedAt = serverData._syncedAt
        ? `${relTime(serverData._syncedAt)} <span class="detail-ts">(${new Date(serverData._syncedAt).toLocaleString()})</span>`
        : '—';
      const version  = serverData.version != null ? `v${serverData.version}` : '—';

      li.innerHTML = `
        <button class="preset-item-toggle" aria-expanded="false">
          <span class="preset-item-chevron">▶</span>
          ${badge}
          <span class="preset-item-name">${esc(name)}</span>
          <span class="preset-item-summary">${esc(author)} · ${relTime(serverData._syncedAt)}</span>
        </button>
        <div class="preset-item-detail hidden">
          <div class="detail-row"><span class="detail-label">Author</span><span class="detail-value">${esc(author)}</span></div>
          <div class="detail-row"><span class="detail-label">Last synced</span><span class="detail-value">${syncedAt}</span></div>
          <div class="detail-row"><span class="detail-label">Version</span><span class="detail-value">${esc(version)}</span></div>
        </div>`;

      li.querySelector('.preset-item-toggle').addEventListener('click', () => {
        const detail  = li.querySelector('.preset-item-detail');
        const chevron = li.querySelector('.preset-item-chevron');
        const btn     = li.querySelector('.preset-item-toggle');
        const open    = detail.classList.toggle('hidden');
        chevron.textContent = open ? '▶' : '▼';
        btn.setAttribute('aria-expanded', String(!open));
      });

      presetListEl.appendChild(li);
    }
  }

  // ── Activity feed ─────────────────────────────────────────────────────────
  function renderFeed(history) {
    feedEl.innerHTML = '';
    if (!history.length) {
      feedEl.innerHTML = '<li class="server-empty">No activity yet.</li>';
      return;
    }
    for (const entry of history) {
      const li = document.createElement('li');
      const hasChanges = entry.changes && entry.changes.length > 0;
      li.className = `feed-entry feed-${entry.action}${hasChanges ? ' feed-has-changes' : ''}`;
      li.innerHTML = `
        <div class="feed-main">
          <span class="feed-action feed-action-${entry.action}">${entry.action}</span>
          <span class="feed-name">${esc(entry.name)}</span>
          <span class="feed-author">by ${esc(entry.author)}</span>
          <span class="feed-time">${relTime(entry.ts)}</span>
          ${hasChanges ? '<button class="feed-expand-btn" aria-expanded="false">▶</button>' : ''}
        </div>
        ${hasChanges ? `<ul class="feed-changes hidden">${entry.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}`;
      if (hasChanges) {
        li.querySelector('.feed-expand-btn').addEventListener('click', (e) => {
          const btn = e.currentTarget;
          const ul  = li.querySelector('.feed-changes');
          const open = ul.classList.toggle('hidden');
          btn.textContent = open ? '▶' : '▼';
          btn.setAttribute('aria-expanded', String(!open));
        });
      }
      feedEl.appendChild(li);
    }
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  function esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  function relTime(iso) {
    const diff = Date.now() - new Date(iso).getTime();
    const s = Math.floor(diff / 1000);
    if (s < 60)   return `${s}s ago`;
    const m = Math.floor(s / 60);
    if (m < 60)   return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24)   return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
  }
}
