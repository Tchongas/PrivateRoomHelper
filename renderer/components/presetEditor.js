import { isAutoSyncEnabled, syncPushPreset, syncDeletePreset } from './syncClient.js';

export function initPresetEditor(api, { showToast, showConfirm }, listRef, getSettings) {
  const form        = document.getElementById('presetForm');
  const title       = document.getElementById('editorTitle');
  const saveBtn     = document.getElementById('btnSave');
  const deleteBtn   = document.getElementById('btnDelete');
  const editorArea  = document.getElementById('editorArea');
  const hintLimit   = document.getElementById('hintTimeLimit');
  const hintAttack  = document.getElementById('hintTimeAttack');

  function secsToHint(val) {
    const n = parseInt(val);
    if (!n || n <= 0) return '';
    const m = Math.floor(n / 60);
    const s = n % 60;
    if (m === 0) return '';
    return s === 0 ? `= ${m}m` : `= ${m}m ${s}s`;
  }

  function updateHints() {
    hintLimit.textContent  = secsToHint(document.getElementById('timeLimit').value);
    hintAttack.textContent = secsToHint(document.getElementById('timeAttack').value);
  }

  let currentName = null;
  const commandEl       = document.getElementById('command');
  const feedbackEl      = document.getElementById('disableCmdFeedback');
  const creativeInput   = document.getElementById('creativePlayers');
  const FEEDBACK_CMD    = '/gamerule sendCommandFeedback false;';
  const LOOT_RE         = /\/data merge block ([\d\-]+) ([\d\-]+) ([\d\-]+) \{\s*LootTable:"minecraft:chests\/([^"]+)"(?:,\s*LootTableSeed:([\w\-]+))?\s*\};/g;
  const CREATIVE_RE     = /\/gamemode creative ([^;]+);/g;

  // ── Structured command state ───────────────────────────────────────────────
  // extraCmd: raw user text that is NOT feedback/loot/creative — the only part
  // the user can freely type into. Loot/creative/feedback are managed by UI.
  let extraCmd = '';

  function splitCommands(str) {
    // Split on ; keeping the delimiter, filter empty
    return (str || '').split(/(?<=;)/).map(s => s.trim()).filter(Boolean);
  }

  function parseCommandIntoState(cmdStr) {
    const parts = splitCommands(cmdStr);
    const lootEntries = [];
    const creativePlayers = [];
    let hasFeedback = false;
    const remaining = [];

    for (const part of parts) {
      if (part === FEEDBACK_CMD.trim() || part === FEEDBACK_CMD) {
        hasFeedback = true;
        continue;
      }
      const creativeM = part.match(/^\/gamemode creative ([^;]+);?$/);
      if (creativeM) {
        creativePlayers.push(creativeM[1].trim());
        continue;
      }
      const lootM = part.match(/^\/data merge block ([\d\-]+) ([\d\-]+) ([\d\-]+) \{\s*LootTable:"minecraft:chests\/([^"]+)"(?:,\s*LootTableSeed:([\w\-]+))?\s*\};?$/s);
      if (lootM) {
        lootEntries.push({
          coords:    `${lootM[1]} ${lootM[2]} ${lootM[3]}`,
          chestType: lootM[4],
          seed:      lootM[5] || ''
        });
        continue;
      }
      remaining.push(part);
    }

    return { hasFeedback, creativePlayers, lootEntries, extraCmd: remaining.join('') };
  }

  function rebuildCommand() {
    const lootData = getLootData();
    const lootCmds = lootData.map(e => buildLootCommand(e.coords, e.seed, e.chestType)).filter(Boolean).join('');
    const creativeCmds = creativeInput.value.trim()
      ? creativeInput.value.split(',').map(p => p.trim()).filter(Boolean).map(p => `/gamemode creative ${p};`).join('')
      : '';
    const feedbackPart = feedbackEl.checked ? FEEDBACK_CMD : '';
    commandEl.value = feedbackPart + lootCmds + creativeCmds + extraCmd;
  }

  feedbackEl.addEventListener('change', rebuildCommand);

  // Keep extraCmd in sync when user types directly in the command field
  commandEl.addEventListener('input', () => {
    const parsed = parseCommandIntoState(commandEl.value);
    feedbackEl.checked  = parsed.hasFeedback;
    extraCmd            = parsed.extraCmd;
    creativeInput.value = parsed.creativePlayers.join(', ');
    // Sync loot rows from parsed loot entries
    syncLootRowsFromParsed(parsed.lootEntries);
  });

  function fields() {
    const isDefault = document.getElementById('gameruleDefault').checked;
    const flagList  = document.getElementById('flagList').value;
    return {
      name:             document.getElementById('name').value,
      overworldSeed:    parseNullableNumber(document.getElementById('overworldSeed').value),
      netherSeed:       parseNullableNumber(document.getElementById('netherSeed').value),
      theEndSeed:       parseNullableNumber(document.getElementById('theEndSeed').value),
      rngSeed:          parseNullableNumber(document.getElementById('rngSeed').value),
      flag: {
        list: isDefault
          ? [{ value: 536887239 }, { value: 1 }]
          : flagList.split(',').map(v => ({ value: parseInt(v.trim()) })).filter(v => !isNaN(v.value))
      },
      command:          document.getElementById('command').value,
      roomName:         document.getElementById('roomName').value,
      waitingImageUrl:  document.getElementById('waitingImageUrl').value,
      availableFakePlayer: document.getElementById('availableFakePlayer').value === 'true',
      fakePlayerLevel:  document.getElementById('fakePlayerLevel').value,
      manualMaxPlayers: parseInt(document.getElementById('manualMaxPlayers').value) || 32,
      completions:      parseInt(document.getElementById('completions').value)      || 0,
      timeLimit:        parseInt(document.getElementById('timeLimit').value)        || 0,
      timeAttack:       parseInt(document.getElementById('timeAttack').value)       || 0,
      seedType:    { value: parseInt(document.getElementById('seedType').value)    || 31 },
      bastionType: { value: parseInt(document.getElementById('bastionType').value) || 15 },
      gameMode:    { type: document.getElementById('gameModeType').value }
    };
  }

  function loadFields(data) {
    document.getElementById('name').value              = data.name || '';
    document.getElementById('overworldSeed').value     = data.option?.overworldSeed ?? '';
    document.getElementById('netherSeed').value        = data.option?.netherSeed    ?? '';
    document.getElementById('theEndSeed').value        = data.option?.theEndSeed    ?? '';
    document.getElementById('rngSeed').value           = data.option?.rngSeed       ?? '';
    const rawFlags  = (data.option?.flag?.list || []).map(v => v.value).join(',');
    const isDefault = rawFlags === '536887239,1';
    document.getElementById('gameruleDefault').checked = isDefault;
    document.getElementById('flagList').value          = isDefault ? '' : rawFlags;
    document.getElementById('gameruleAdvanced').classList.toggle('hidden', isDefault);
    const parsed = parseCommandIntoState(data.option?.command || '');
    feedbackEl.checked  = parsed.hasFeedback;
    creativeInput.value = parsed.creativePlayers.join(', ');
    extraCmd            = parsed.extraCmd;
    commandEl.value     = data.option?.command || '';
    document.getElementById('roomName').value          = data.option?.roomName          || '';
    document.getElementById('waitingImageUrl').value   = data.option?.waitingImageUrl   || '';
    document.getElementById('availableFakePlayer').value = data.option?.availableFakePlayer ? 'true' : 'false';
    document.getElementById('fakePlayerLevel').value   = data.option?.fakePlayerLevel   || 'RANDOM';
    document.getElementById('manualMaxPlayers').value  = data.option?.manualMaxPlayers  ?? 32;
    document.getElementById('completions').value       = data.option?.completions       ?? 0;
    document.getElementById('timeLimit').value         = data.option?.timeLimit         ?? 0;
    document.getElementById('timeAttack').value        = data.option?.timeAttack        ?? 0;
    document.getElementById('bastionType').value       = data.option?.bastionType?.value ?? 15;
    document.getElementById('seedType').value          = data.option?.seedType?.value   ?? 31;
    document.getElementById('gameModeType').value      = data.option?.gameMode?.type    || 'default';
  }

  function clear() {
    const s = (getSettings && getSettings()) || {};
    form.reset();
    const parsed = parseCommandIntoState(s.defaultCommand || '');
    feedbackEl.checked  = parsed.hasFeedback;
    creativeInput.value = parsed.creativePlayers.join(', ');
    extraCmd            = parsed.extraCmd;
    commandEl.value     = s.defaultCommand || '';
    document.getElementById('manualMaxPlayers').value = s.defaultMaxPlayers  ?? 32;
    document.getElementById('timeLimit').value        = s.defaultTimeLimit   ?? 0;
    document.getElementById('timeAttack').value       = s.defaultTimeAttack  ?? 0;
    document.getElementById('completions').value      = 0;
    document.getElementById('bastionType').value      = 15;
    document.getElementById('seedType').value         = 31;
    document.getElementById('gameModeType').value     = 'default';
    const useDefault = s.defaultGamerule !== false;
    document.getElementById('gameruleDefault').checked = useDefault;
    document.getElementById('gameruleAdvanced').classList.toggle('hidden', useDefault);
    clearLootRows();
    updateHints();
  }

  async function loadPreset(name) {
    if (!name) {
      currentName = null;
      title.textContent = 'New Preset';
      deleteBtn.disabled = true;
      editorArea.classList.remove('is-editing');
      clear();
      return;
    }
    const data = await api.presetsRead(name);
    if (!data) return;
    currentName = name;
    title.textContent = name;
    deleteBtn.disabled = false;
    editorArea.classList.add('is-editing');
    loadFields(data);
    clearLootRows();
    // Prefer saved lootData; fall back to parsing from command string
    const lootSource = (data.option?.lootData && data.option.lootData.length)
      ? data.option.lootData
      : parseCommandIntoState(data.option?.command || '').lootEntries;
    lootSource.forEach(e => addLootRow(e.coords, e.seed, e.chestType || 'stronghold_corridor'));
    rebuildCommand();
    updateHints();
  }

  // ── Sync: dirty tracking + push logic ──────────────────────────────────
  const _dirtyPayloads = new Map(); // name → payload

  function markDirty(name, payload) {
    if (isAutoSyncEnabled()) _dirtyPayloads.set(name, payload);
  }

  async function pushPayload(name, payload) {
    const res = await syncPushPreset(name, payload);
    if (res && res._syncedAt) api.presetsWrite(name, { ...payload, _syncedAt: res._syncedAt }).catch(() => {});
    _dirtyPayloads.delete(name);
  }

  async function flushDirty() {
    for (const [name, payload] of _dirtyPayloads) {
      await pushPayload(name, payload).catch(() => {});
    }
  }

  // 30-second interval push
  if (isAutoSyncEnabled()) {
    setInterval(() => { if (_dirtyPayloads.size) flushDirty(); }, 30_000);
  }

  // Flush on app close
  api.onBeforeClose(async () => {
    if (isAutoSyncEnabled()) await flushDirty();
    api.closeReady();
  });

  async function save({ silent = false, push = false } = {}) {
    const f    = fields();
    const name = f.name.trim();
    if (!name) {
      if (!silent) { showToast('Preset name is required', 'error'); document.getElementById('name').focus(); }
      return;
    }
    const s = getSettings();
    const payload = {
      author: s.userName || '',
      name,
      option: {
        overworldSeed:      f.overworldSeed,
        netherSeed:         f.netherSeed,
        theEndSeed:         f.theEndSeed,
        rngSeed:            f.rngSeed,
        flag:               f.flag,
        command:            commandEl.value,
        roomName:           f.roomName,
        waitingImageUrl:    f.waitingImageUrl,
        availableFakePlayer: f.availableFakePlayer,
        fakePlayerLevel:    f.fakePlayerLevel,
        manualMaxPlayers:   f.manualMaxPlayers,
        completions:        f.completions,
        timeLimit:          f.timeLimit,
        timeAttack:         f.timeAttack,
        seedType:           f.seedType,
        bastionType:        f.bastionType,
        gameMode:           f.gameMode,
        lootData:           getLootData()
      },
      version: 2
    };
    await api.presetsWrite(name, payload);
    if (isAutoSyncEnabled()) {
      if (push) {
        pushPayload(name, payload).catch(() => {});
      } else {
        markDirty(name, payload);
      }
    }
    const isNew = currentName !== name;
    currentName = name;
    title.textContent = name;
    deleteBtn.disabled = false;
    editorArea.classList.add('is-editing');
    if (listRef) await listRef.load();
    if (listRef) listRef.select(name);
    if (!silent) showToast(isNew ? `Preset "${name}" created` : `Preset "${name}" saved`, 'success');
  }

  async function deletePreset() {
    if (!currentName) return;
    showConfirm(`Delete preset "${currentName}"?`, async () => {
      if (isAutoSyncEnabled()) syncDeletePreset(currentName).catch(() => {});
      await api.presetsDelete(currentName);
      const deleted = currentName;
      currentName = null;
      title.textContent = 'New Preset';
      deleteBtn.disabled = true;
      editorArea.classList.remove('is-editing');
      clear();
      if (listRef) await listRef.load();
      showToast(`Preset "${deleted}" deleted`, 'info');
    });
  }

  saveBtn.addEventListener('click', () => save({ push: true }));
  deleteBtn.addEventListener('click', deletePreset);

  // ── Auto-save / keyboard shortcuts ────────────────────────────────────────
  let _autoSaveTimer = null;

  function scheduleAutoSave() {
    const s = getSettings && getSettings();
    if (!s?.autoSave) return;
    if (!currentName) return; // no name yet — user must save manually first
    clearTimeout(_autoSaveTimer);
    _autoSaveTimer = setTimeout(() => save({ silent: true }), 600);
  }

  // Ctrl+S anywhere in the editor — saves AND pushes
  editorArea.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      save({ push: true });
    }
  });

  // Enter on a single-line input saves (except textarea, select)
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const tag = e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
    e.preventDefault();
    save();
  });

  // Auto-save: watch all inputs/selects inside the form
  form.addEventListener('input',  scheduleAutoSave);
  form.addEventListener('change', scheduleAutoSave);

  // Paste seeds
  const pasteBtn = document.getElementById('btnPasteSeeds');
  pasteBtn.addEventListener('click', async () => {
    try {
      const text  = await navigator.clipboard.readText();
      const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
      const map   = { 'Overworld': 'overworldSeed', 'Nether': 'netherSeed',
                      'The End': 'theEndSeed', 'End': 'theEndSeed', 'RNG': 'rngSeed' };
      let pasted  = 0;
      lines.forEach(line => {
        const m = line.match(/^(.+?):\s*(.+)$/);
        if (!m) return;
        const field = map[m[1]];
        if (field) { document.getElementById(field).value = m[2]; pasted++; }
      });
      if (pasted > 0) showToast(`${pasted} seed${pasted > 1 ? 's' : ''} pasted`, 'success');
      else showToast('No seeds found in clipboard', 'info');
    } catch {
      showToast('Cannot read clipboard', 'error');
    }
  });

  // Creative mode players — live: typing in the field updates the command directly
  creativeInput.addEventListener('input', rebuildCommand);
  document.getElementById('btnApplyCreative').addEventListener('click', () => {
    if (!creativeInput.value.trim()) { showToast('Enter at least one player name', 'info'); return; }
    rebuildCommand();
    showToast('Creative players applied', 'success');
  });
  creativeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); rebuildCommand(); showToast('Creative players applied', 'success'); }
  });

  // ── Custom Loot ────────────────────────────────────────────────────────────
  const lootList    = document.getElementById('lootList');
  const lootTemplate = document.getElementById('lootRowTemplate');

  function parseCoords(raw) {
    // Accepts '/execute ... run tp @s X Y Z ...' or plain 'X Y Z'
    const tpMatch = raw.match(/run\s+tp\s+\S+\s+([\d.\-]+)\s+([\d.\-]+)\s+([\d.\-]+)/);
    if (tpMatch) return [Math.floor(parseFloat(tpMatch[1])), Math.floor(parseFloat(tpMatch[2])), Math.floor(parseFloat(tpMatch[3]))];
    const plain = raw.trim().split(/\s+/);
    if (plain.length >= 3) {
      const [x,y,z] = plain.map(v => Math.floor(parseFloat(v)));
      if (!isNaN(x) && !isNaN(y) && !isNaN(z)) return [x, y, z];
    }
    return null;
  }

  const CHEST_PREFIX = 'minecraft:chests/';

  function buildLootCommand(coordsRaw, seed, chestType) {
    const coords = parseCoords(coordsRaw);
    if (!coords) return '';
    const [x, y, z] = coords;
    const table    = `${CHEST_PREFIX}${chestType || 'stronghold_corridor'}`;
    const seedPart = seed !== '' && seed !== null && seed !== undefined ? `\n  LootTableSeed:${seed}` : '';
    return `/data merge block ${x} ${y} ${z} {\n  LootTable:"${table}",${seedPart}\n};`;
  }

  function getChestType(row) {
    const sel = row.querySelector('.loot-chest-select').value;
    if (sel === '__custom__') return row.querySelector('.loot-chest-custom').value.trim() || 'stronghold_corridor';
    return sel;
  }

  // syncLootRowsFromParsed: called when user edits the command field directly
  // Updates existing rows by coords-key match, adds new ones, removes gone ones
  function syncLootRowsFromParsed(entries) {
    const rows = Array.from(lootList.querySelectorAll('.loot-row'));
    // Remove rows whose coords no longer appear in parsed entries
    const entryCoordKeys = new Set(entries.map(e => e.coords));
    rows.forEach(row => {
      const key = row.querySelector('.loot-coords').value.trim();
      if (!entryCoordKeys.has(key)) row.remove();
    });
    // Update existing or add new
    for (const entry of entries) {
      const existing = Array.from(lootList.querySelectorAll('.loot-row'))
        .find(r => r.querySelector('.loot-coords').value.trim() === entry.coords);
      if (existing) {
        existing.querySelector('.loot-seed').value = entry.seed;
        const sel = existing.querySelector('.loot-chest-select');
        const cust = existing.querySelector('.loot-chest-custom');
        const known = Array.from(sel.options).map(o => o.value).filter(v => v !== '__custom__');
        if (known.includes(entry.chestType)) {
          sel.value = entry.chestType;
          cust.classList.add('hidden');
        } else {
          sel.value = '__custom__';
          cust.value = entry.chestType;
          cust.classList.remove('hidden');
        }
      } else {
        addLootRow(entry.coords, entry.seed, entry.chestType || 'stronghold_corridor');
      }
    }
  }

  function updateLootRow(row) {
    const coords    = row.querySelector('.loot-coords').value.trim();
    const seed      = row.querySelector('.loot-seed').value.trim();
    const chestType = getChestType(row);
    const preview   = row.querySelector('.loot-row-preview');
    preview.textContent = coords ? buildLootCommand(coords, seed, chestType) : '';
    rebuildCommand();
  }

  function addLootRow(coordsVal = '', seedVal = '', chestTypeVal = 'stronghold_corridor') {
    const clone = lootTemplate.content.cloneNode(true);
    const row   = clone.querySelector('.loot-row');
    const coordsInput   = row.querySelector('.loot-coords');
    const seedInput     = row.querySelector('.loot-seed');
    const chestSelect   = row.querySelector('.loot-chest-select');
    const chestCustom   = row.querySelector('.loot-chest-custom');
    coordsInput.value = coordsVal;
    seedInput.value   = seedVal;

    // Set chest type — if value not in dropdown, use custom
    const known = Array.from(chestSelect.options).map(o => o.value).filter(v => v !== '__custom__');
    if (known.includes(chestTypeVal)) {
      chestSelect.value = chestTypeVal;
      chestCustom.classList.add('hidden');
    } else {
      chestSelect.value = '__custom__';
      chestCustom.value = chestTypeVal;
      chestCustom.classList.remove('hidden');
    }

    chestSelect.addEventListener('change', () => {
      chestCustom.classList.toggle('hidden', chestSelect.value !== '__custom__');
      updateLootRow(row);
    });

    const update = () => updateLootRow(row);
    coordsInput.addEventListener('input', update);
    seedInput.addEventListener('input', update);
    chestCustom.addEventListener('input', update);

    row.querySelector('.btn-paste-coords').addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        const coords = parseCoords(text);
        if (coords) {
          coordsInput.value = coords.join(' ');
          update();
          showToast('Coords pasted', 'success');
        } else {
          showToast('No valid coords found in clipboard', 'info');
        }
      } catch { showToast('Cannot read clipboard', 'error'); }
    });

    row.querySelector('.btn-loot-remove').addEventListener('click', () => {
      row.remove();
      rebuildCommand();
    });

    lootList.appendChild(row);
    update();
    return row;
  }

  function clearLootRows() {
    lootList.innerHTML = '';
  }

  function getLootData() {
    return Array.from(lootList.querySelectorAll('.loot-row')).map(row => ({
      coords:    row.querySelector('.loot-coords').value.trim(),
      seed:      row.querySelector('.loot-seed').value.trim(),
      chestType: getChestType(row)
    })).filter(e => e.coords);
  }

  document.getElementById('btnAddLoot').addEventListener('click', () => addLootRow());

  // Timing hints — live update
  document.getElementById('timeLimit').addEventListener('input', updateHints);
  document.getElementById('timeAttack').addEventListener('input', updateHints);
  updateHints();

  // Gamerule toggle
  const gameruleDefault  = document.getElementById('gameruleDefault');
  const gameruleAdvanced = document.getElementById('gameruleAdvanced');
  gameruleDefault.addEventListener('change', () => {
    gameruleAdvanced.classList.toggle('hidden', gameruleDefault.checked);
  });

  // Advanced section toggle
  const advancedToggle = document.getElementById('btnToggleAdvanced');
  const advancedBody   = document.getElementById('advancedBody');
  advancedToggle.addEventListener('click', () => {
    const expanded = advancedToggle.getAttribute('aria-expanded') === 'true';
    advancedToggle.setAttribute('aria-expanded', String(!expanded));
    advancedBody.classList.toggle('hidden', expanded);
  });

  return { loadPreset, clear };
}

function parseNullableNumber(v) {
  v = v.trim();
  return v === '' || v === 'null' ? null : v;
}
