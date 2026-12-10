const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("htsfxDesktop", Object.freeze({
  setExporting: (active) => ipcRenderer.send("htsfx:exporting", active === true),
  keepAwake: (active) => ipcRenderer.send("htsfx:keep-awake", active === true),
  showFile: (file) => ipcRenderer.send("htsfx:show-file", String(file || "")),
  dragFile: (file) => ipcRenderer.send("htsfx:drag-file", String(file || "")),
}));
