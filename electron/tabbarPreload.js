const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tabbarAPI", {
  getTabs: () => ipcRenderer.invoke("tabs:get-all"),
  createTab: (initialRoute) => ipcRenderer.invoke("tabs:create", initialRoute),
  switchTab: (tabId) => ipcRenderer.invoke("tabs:switch", tabId),
  closeTab: (tabId) => ipcRenderer.invoke("tabs:close", tabId),
  duplicateTab: (tabId) => ipcRenderer.invoke("tabs:duplicate", tabId),
  toggleNavMenu: () => ipcRenderer.send("tabs:toggle-nav-menu"),
  navigateActiveTab: (route) => ipcRenderer.send("tabs:navigate-active", route),
  onTabsUpdated: (callback) => {
    ipcRenderer.on("tabs:updated", (_event, payload) => callback(payload));
  },
  minimizeApp: () => ipcRenderer.send("app-minimize"),
  maximizeApp: () => ipcRenderer.send("app-maximize"),
  requestCloseApp: () => ipcRenderer.send("app-request-close"),
});
