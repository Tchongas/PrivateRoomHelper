const fs = require('fs');
const path = require('path');
const os = require('os');

const SETTINGS_FILE = path.join(os.homedir(), '.private-room-helper-settings.json');

const DEFAULT_SETTINGS = {
  userName: '',
  theme: 'dark',
  fontSize: 'medium',
  language: 'en',
  defaultGamerule: true,
  defaultMaxPlayers: 32,
  defaultTimeLimit: 0,
  defaultTimeAttack: 0,
  defaultCommand: '',
  syncEnabled: false,
  syncAuto: false,
  syncUrl: '',
  syncPassword: '',
  presetsPath: 'C:\\Users\\tchon.DESKTOP-AFUB5ET\\mcsrranked\\presets',
  debugMode: false,
  autoSave: true,
  confirmDelete: true,
  backupCount: 3
};

function load() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
      return { ...DEFAULT_SETTINGS, ...data };
    }
  } catch (error) {
    console.error('Failed to load settings:', error);
  }
  return { ...DEFAULT_SETTINGS };
}

function save(settings) {
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
    return true;
  } catch (error) {
    console.error('Failed to save settings:', error);
    return false;
  }
}

function reset() {
  return save({ ...DEFAULT_SETTINGS });
}

module.exports = { load, save, reset };
