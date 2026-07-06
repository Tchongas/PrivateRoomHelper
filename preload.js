const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  selectFiles: () => ipcRenderer.invoke('select-files'),
  getConfig: () => ipcRenderer.invoke('get-config'),
  setConfig: (data) => ipcRenderer.invoke('set-config', data),
  runMacro: (param) => ipcRenderer.invoke('run-macro', param),
  onShowTab: (callback) => ipcRenderer.on('show-tab', (_, tab) => callback(tab)),
  onBeforeClose: (callback) => ipcRenderer.on('app-before-close', () => callback()),
  closeReady: () => ipcRenderer.invoke('app-close-ready'),
  presetsList: () => ipcRenderer.invoke('presets-list'),
  presetsRead: (name) => ipcRenderer.invoke('presets-read', name),
  presetsWrite: (name, data) => ipcRenderer.invoke('presets-write', name, data),
  presetsDelete: (name) => ipcRenderer.invoke('presets-delete', name),
  settingsLoad: () => ipcRenderer.invoke('settings-load'),
  settingsSave: (settings) => ipcRenderer.invoke('settings-save', settings),
  settingsReset: () => ipcRenderer.invoke('settings-reset'),
  browseFolder: () => ipcRenderer.invoke('browse-folder')
});
