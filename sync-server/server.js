require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const path    = require('path');
const fs      = require('fs');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Storage ────────────────────────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function presetPath(name) {
  return path.join(DATA_DIR, `${name}.json`);
}

function listPresets() {
  return fs.readdirSync(DATA_DIR)
    .filter(f => f.endsWith('.json') && !f.startsWith('_'))
    .map(f => f.slice(0, -5));
}

function safeReadJson(text) {
  const safe = text.replace(
    /("(?:overworldSeed|netherSeed|theEndSeed|rngSeed)"\s*:\s*)(-?\d{10,})/g,
    '$1"$2"'
  );
  return JSON.parse(safe);
}

function readPreset(name) {
  const p = presetPath(name);
  if (!fs.existsSync(p)) return null;
  return safeReadJson(fs.readFileSync(p, 'utf8'));
}

function writePreset(name, data, syncedAt) {
  const stamped = { ...data, _syncedAt: syncedAt || new Date().toISOString() };
  fs.writeFileSync(presetPath(name), JSON.stringify(stamped, null, 2));
}

// ── History (ring buffer, last 200 events, persisted to JSONL) ─────────────
const HISTORY_MAX  = 200;
const HISTORY_FILE = path.join(DATA_DIR, '_history.jsonl');
const history = [];

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return;
  try {
    const lines = fs.readFileSync(HISTORY_FILE, 'utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      try { history.push(JSON.parse(line)); } catch {}
    }
    // Keep only the last HISTORY_MAX entries (file may be older/larger)
    if (history.length > HISTORY_MAX) history.splice(0, history.length - HISTORY_MAX);
    // In-memory order is newest-first
    history.reverse();
    console.log(`  → Loaded ${history.length} history entries from disk`);
  } catch (e) {
    console.error('  → Failed to load history:', e.message);
  }
}

function appendHistoryToDisk(entry) {
  try {
    fs.appendFileSync(HISTORY_FILE, JSON.stringify(entry) + '\n');
    // Trim file if it exceeds HISTORY_MAX lines
    const lines = fs.readFileSync(HISTORY_FILE, 'utf8').split('\n').filter(Boolean);
    if (lines.length > HISTORY_MAX) {
      fs.writeFileSync(HISTORY_FILE, lines.slice(lines.length - HISTORY_MAX).join('\n') + '\n');
    }
  } catch (e) {
    console.error('  → Failed to write history:', e.message);
  }
}

// Human-readable labels for diffable option fields
const FIELD_LABELS = {
  overworldSeed: 'Overworld seed',
  netherSeed:    'Nether seed',
  theEndSeed:    'End seed',
  rngSeed:       'RNG seed',
  command:       'Command',
  roomName:      'Room name',
  manualMaxPlayers: 'Max players',
  completions:   'Completions',
  timeLimit:     'Time limit',
  timeAttack:    'Time attack',
  waitingImageUrl: 'Waiting image',
  availableFakePlayer: 'Fake player',
  fakePlayerLevel: 'Fake player level',
};

function diffPresets(oldData, newData) {
  if (!oldData) return [];
  const changes = [];
  const oldOpt = oldData.option || {};
  const newOpt = newData.option || {};
  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    const ov = JSON.stringify(oldOpt[key] ?? null);
    const nv = JSON.stringify(newOpt[key] ?? null);
    if (ov !== nv) changes.push(label);
  }
  // Nested: flag list
  const oldFlags = JSON.stringify((oldOpt.flag?.list || []).map(f => f.value));
  const newFlags = JSON.stringify((newOpt.flag?.list || []).map(f => f.value));
  if (oldFlags !== newFlags) changes.push('Gamerule flags');
  // Nested: seedType, bastionType, gameMode
  if (JSON.stringify(oldOpt.seedType) !== JSON.stringify(newOpt.seedType)) changes.push('Seed type');
  if (JSON.stringify(oldOpt.bastionType) !== JSON.stringify(newOpt.bastionType)) changes.push('Bastion type');
  if (JSON.stringify(oldOpt.gameMode) !== JSON.stringify(newOpt.gameMode)) changes.push('Game mode');
  // Loot data: just count changes
  const oldLoot = JSON.stringify(oldOpt.lootData || []);
  const newLoot = JSON.stringify(newOpt.lootData || []);
  if (oldLoot !== newLoot) changes.push('Custom loot');
  return changes;
}

function addHistory(action, name, author, changes) {
  const entry = { action, name, author: author || 'unknown', ts: new Date().toISOString() };
  if (changes && changes.length) entry.changes = changes;
  history.unshift(entry);
  if (history.length > HISTORY_MAX) history.length = HISTORY_MAX;
  appendHistoryToDisk(entry);
}

loadHistory();

function deletePreset(name) {
  const p = presetPath(name);
  if (!fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  return true;
}

// ── Auth ────────────────────────────────────────────────────────────────────
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';
if (!AUTH_TOKEN) {
  console.warn('\x1b[33mWARN\x1b[0m AUTH_TOKEN not set — server is open to anyone!');
}

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    const color = res.statusCode >= 400 ? '\x1b[31m' : '\x1b[32m';
    console.log(`${color}${req.method}\x1b[0m ${req.path} → ${res.statusCode} (${ms}ms) [${req.ip}]`);
  });
  next();
});

// Auth middleware — /health is always public for uptime checks
app.use((req, res, next) => {
  if (req.path === '/health') return next();
  if (!AUTH_TOKEN) return next();
  const header = req.headers['authorization'] || '';
  const token  = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (token !== AUTH_TOKEN) {
    console.log(`  \x1b[31mUnauthorized\x1b[0m ${req.method} ${req.path} [${req.ip}]`);
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

// ── Routes ─────────────────────────────────────────────────────────────────

// GET /history — last 200 actions
app.get('/history', (req, res) => {
  res.json({ history });
});

// GET /health — quick liveness check
app.get('/health', (req, res) => {
  const names = listPresets();
  res.json({ ok: true, presets: names.length, uptime: Math.floor(process.uptime()) });
});

// GET /presets — list all preset names
app.get('/presets', (req, res) => {
  const names = listPresets();
  console.log(`  → Listed ${names.length} preset(s): ${names.join(', ') || '(none)'}`);
  res.json({ presets: names });
});

// GET /presets/all — return full data for every preset
app.get('/presets/all', (req, res) => {
  const names = listPresets();
  const all = {};
  for (const name of names) all[name] = readPreset(name);
  console.log(`  → Returned all ${names.length} preset(s)`);
  res.json(all);
});

// GET /presets/:name — get a single preset
app.get('/presets/:name', (req, res) => {
  const data = readPreset(req.params.name);
  if (!data) {
    console.log(`  → Not found: "${req.params.name}"`);
    return res.status(404).json({ error: 'Not found' });
  }
  console.log(`  → Served preset "${req.params.name}"`);
  res.json(data);
});

// POST /presets/:name — create or update a preset
app.post('/presets/:name', (req, res) => {
  const name = req.params.name;
  if (!name || !/^[\w\-. ]+$/.test(name)) {
    console.log(`  → Rejected invalid name: "${name}"`);
    return res.status(400).json({ error: 'Invalid preset name' });
  }
  const body = req.body;
  if (!body || typeof body !== 'object') {
    console.log(`  → Rejected invalid body for "${name}"`);
    return res.status(400).json({ error: 'Invalid body' });
  }
  const existing = readPreset(name);
  const author = body.author || body._author || 'unknown';
  const syncedAt = new Date().toISOString();
  const changes = existing ? diffPresets(existing, body) : [];
  writePreset(name, body, syncedAt);
  const action = existing ? 'updated' : 'created';
  addHistory(action, name, author, changes);
  if (changes.length) console.log(`  → ${action} "${name}" by ${author}: ${changes.join(', ')}`);
  else console.log(`  → ${action} preset "${name}" by ${author}`);
  res.json({ ok: true, name, _syncedAt: syncedAt });
});

// DELETE /presets/:name — delete a preset
app.delete('/presets/:name', (req, res) => {
  const ok = deletePreset(req.params.name);
  if (!ok) {
    console.log(`  → Delete failed, not found: "${req.params.name}"`);
    return res.status(404).json({ error: 'Not found' });
  }
  const authorHdr = req.headers['x-author'] || 'unknown';
  addHistory('deleted', req.params.name, authorHdr);
  console.log(`  → Deleted preset "${req.params.name}" by ${authorHdr}`);
  res.json({ ok: true });
});

// ── Error handler ──────────────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error(`\x1b[31mERROR\x1b[0m ${req.method} ${req.path}:`, err.message);
  res.status(500).json({ error: 'Internal server error' });
});

process.on('uncaughtException',   (err)    => console.error('\x1b[31mUncaught exception:\x1b[0m', err));
process.on('unhandledRejection',  (reason) => console.error('\x1b[31mUnhandled rejection:\x1b[0m', reason));

// ── Start ───────────────────────────────────────────────────────────────────
const server = app.listen(PORT, () => {
  console.log(`Private Room Helper sync server running on http://localhost:${PORT}`);
  console.log(`  GET    /presets          — list preset names`);
  console.log(`  GET    /presets/all      — all preset data`);
  console.log(`  GET    /presets/:name    — single preset`);
  console.log(`  POST   /presets/:name    — create/update`);
  console.log(`  DELETE /presets/:name    — delete`);
  console.log(`  GET    /health           — liveness check`);
});

process.on('SIGTERM', () => {
  console.log('\x1b[33mSIGTERM received, shutting down...\x1b[0m');
  server.close(() => { console.log('Server closed.'); process.exit(0); });
});
