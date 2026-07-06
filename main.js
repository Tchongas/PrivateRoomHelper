const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('path');
const config = require('./config');
const presets = require('./presets');
const settingsStorage = require('./settingsStorage');

let _forceClose = false;

function createWindow() {
  const win = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadFile('index.html');

  win.on('close', (e) => {
    if (_forceClose) return;
    e.preventDefault();
    win.webContents.send('app-before-close');
  });
}

ipcMain.handle('app-close-ready', () => {
  _forceClose = true;
  const wins = BrowserWindow.getAllWindows();
  if (wins.length) wins[0].close();
});

const menuTemplate = [
  {
    label: 'File',
    submenu: [
      {
        label: 'Settings',
        click: (item, win) => win && win.webContents.send('show-tab', 'settings')
      },
      { type: 'separator' },
      { label: 'Exit', role: 'quit' }
    ]
  }
];

Menu.setApplicationMenu(Menu.buildFromTemplate(menuTemplate));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('select-files', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openFile', 'multiSelections']
  });
  return canceled ? [] : filePaths;
});

ipcMain.handle('get-config', () => config.load());
ipcMain.handle('set-config', (_, data) => config.save(data));
ipcMain.handle('run-macro', async (_, param) => {
  console.log('Running macro with:', param);
  return 'done';
});

ipcMain.handle('presets-list', () => presets.list());
ipcMain.handle('presets-read', (_, name) => presets.read(name));
ipcMain.handle('presets-write', (_, name, data) => presets.write(name, data));

ipcMain.handle('settings-load', () => settingsStorage.load());
ipcMain.handle('settings-save', (_, settings) => settingsStorage.save(settings));
ipcMain.handle('settings-reset', () => settingsStorage.reset());

ipcMain.handle('browse-folder', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    properties: ['openDirectory']
  });
  return canceled ? null : filePaths[0];
});
ipcMain.handle('presets-delete', (_, name) => presets.remove(name));
