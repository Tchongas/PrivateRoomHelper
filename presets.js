const fs = require('fs');
const path = require('path');

const PRESETS_DIR = 'C:\\Users\\tchon.DESKTOP-AFUB5ET\\mcsrranked\\presets';

function ensureDir() {
  if (!fs.existsSync(PRESETS_DIR)) {
    fs.mkdirSync(PRESETS_DIR, { recursive: true });
  }
}

function list() {
  ensureDir();
  return fs.readdirSync(PRESETS_DIR)
    .filter(f => f.endsWith('.rsp'))
    .map(f => f.slice(0, -4));
}

const SEED_KEYS = new Set(['overworldSeed', 'netherSeed', 'theEndSeed', 'rngSeed']);

function safeReadJson(text) {
  // Replace unquoted large integers on known seed keys before JSON.parse
  // e.g. "overworldSeed": 4883043336765256145  →  "overworldSeed": "4883043336765256145"
  const safe = text.replace(
    /("(?:overworldSeed|netherSeed|theEndSeed|rngSeed)"\s*:\s*)(-?\d{10,})/g,
    '$1"$2"'
  );
  return JSON.parse(safe);
}

function read(name) {
  ensureDir();
  const filePath = path.join(PRESETS_DIR, `${name}.rsp`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return safeReadJson(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function write(name, data) {
  ensureDir();
  const filePath = path.join(PRESETS_DIR, `${name}.rsp`);
  const safe = data && data.option ? {
    ...data,
    option: {
      ...data.option,
      overworldSeed: data.option.overworldSeed != null ? String(data.option.overworldSeed) : data.option.overworldSeed,
      netherSeed:    data.option.netherSeed    != null ? String(data.option.netherSeed)    : data.option.netherSeed,
      theEndSeed:    data.option.theEndSeed    != null ? String(data.option.theEndSeed)    : data.option.theEndSeed,
      rngSeed:       data.option.rngSeed       != null ? String(data.option.rngSeed)       : data.option.rngSeed,
    }
  } : data;
  fs.writeFileSync(filePath, JSON.stringify(safe, null, 2));
}

function remove(name) {
  ensureDir();
  const filePath = path.join(PRESETS_DIR, `${name}.rsp`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }
  return false;
}

module.exports = { list, read, write, remove };
