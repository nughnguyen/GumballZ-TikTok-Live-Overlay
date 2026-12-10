// Cầu nối desktop cho GumballZ Studio: trang Studio gọi các hàm này để báo
// trạng thái xuất video, giữ máy thức khi xuất, mở thư mục chứa file đã xuất
// và kéo file vào OBS. Đầu kia là electron/main.js (installGumballzFxDesktopBridge).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("gumballzFxDesktop", Object.freeze({
  setExporting: (active) => ipcRenderer.send("gumballz-fx:exporting", active === true),
  keepAwake: (active) => ipcRenderer.send("gumballz-fx:keep-awake", active === true),
  showFile: (file) => ipcRenderer.send("gumballz-fx:show-file", String(file || "")),
  dragFile: (file) => ipcRenderer.send("gumballz-fx:drag-file", String(file || "")),
}));
