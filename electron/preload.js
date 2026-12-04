const { contextBridge, ipcRenderer } = require("electron");

// Keep a copy of the original console object
const originalConsole = { ...console };

contextBridge.exposeInMainWorld("electron", {
  ipcRenderer: {
    send: (channel, ...args) => {
      const validSendChannels = ["print-label", "print-invoice", "log", "auth:activity"];
      if (validSendChannels.includes(channel)) {
        ipcRenderer.send(channel, ...args);
      }
    },
    invoke: (channel, ...args) => {
      const validInvokeChannels = [
        "print-check",
        "print-transaction",
        "process-report",
        "print-custom-label",
        "license-updated-restart-app",
        "get-machine-id",
        "generate-excel-report",
        "select-logo",
        "copy-product-image",
        "dialog:open-image",
        "backup-database",
        "restore-database",
        "get-printers",
        "dialog:open-file",
        "read-excel-file",
        "export-sales-to-excel",
        "export-sales-to-pdfs",
        "export-main-categories",
        "export-all-subcategories",
        "print-shipping-label",
        "print-non-gst-receipt",
        "print-customer-ledger",
        "print-supplier-ledger",
        "export-non-gst-sales-to-pdfs",
        "export-non-gst-items-to-excel",
        "print-bulk-labels",
        "open-external-url",
        "upload-invoice-to-drive",

        // WhatsApp & External
        "whatsapp-get-status",
        "whatsapp-send-message",
        "whatsapp-send-invoice-pdf",
        "whatsapp-customer-ledger", // ✅ Added this missing channel
        "open-external-url",
        "whatsapp-restart",
        "whatsapp-bulk-reminders",
        "whatsapp-get-settings",
        "whatsapp-save-settings",
        "whatsapp-test-official",
        "whatsapp-test-msg91",
        "whatsapp-open-msg91-signup",
        "whatsapp-get-analytics",
        "whatsapp-get-templates",
        "whatsapp-save-template",
        "whatsapp-delete-template",
        "whatsapp-set-default-template",
        "whatsapp-verify-meta-templates",
        "whatsapp-register-all-templates",

        // Auth & Utils
        "login-admin",
        "dialog:open-directory",

        // Google Drive
        "gdrive-status",
        "gdrive-login",
        "get-gdrive-token-expiry",
        "check-gdrive-token-expiry",

        // ✅ Connection & Network Channels
        "get-network-details",
        "set-manual-server",
        "get-manual-server",

        // ✅ Updater Channels
        "check-for-updates",
        "get-app-version",
        "restart-app",

        // ✅ Cloud Sync Channels
        "connect-cloud-sync",
        "disconnect-cloud-sync",

        "license-updated-restart-app",
        "launch-main-app",

        "generate-template-preview",
        "generate-label-preview",

        "get-app-mode",
        "get-server-url",
        "get-local-ip",
        "get-store-val",
        "set-store-val",
        "tabs:get-all",
        "tabs:create",
        "tabs:switch",
        "tabs:close",
        "tabs:duplicate",
        "auth:get-session",
        "auth:set-session",
      ];
      if (validInvokeChannels.includes(channel)) {
        return ipcRenderer.invoke(channel, ...args);
      } else {
        return Promise.reject(`Invalid invoke channel: ${channel}`);
      }
    },
    on: (channel, callback) => {
      const validReceiveChannels = [
        "export-progress",
        "whatsapp-status",
        "gdrive-connected",
        "gdrive-token-expired",
        "gdrive-token-expiring",
        "license-key-received",
        // ✅ Updater Events
        "update-available",
        "update-not-available",
        "update-progress",
        "update-downloaded",
        "update-error",
      ];
      if (validReceiveChannels.includes(channel)) {
        ipcRenderer.on(channel, (event, ...args) => callback(...args));
      }
    },
    removeAllListeners: (channel) => {
      const validReceiveChannels = [
        "export-progress",
        "whatsapp-status",
        "whatsapp-restart",
        "gdrive-connected",
        "license-key-received",
        "update-available",
        "update-not-available",
        "update-progress",
        "update-downloaded",
        "update-error",
      ];
      if (validReceiveChannels.includes(channel)) {
        ipcRenderer.removeAllListeners(channel);
      }
    },
  },

  // --- HELPER FUNCTIONS ---
  onSetAppMode: (callback) => {
    ipcRenderer.on("set-app-mode", (event, mode) => callback(mode));
  },
  onSetServerUrl: (callback) => {
    ipcRenderer.on("set-server-url", (event, url) => {
      callback(url);
    });
  },
  onLicenseKeyReceived: (callback) => {
    ipcRenderer.on("license-key-received", (event, key) => callback(key));
  },
  getAppMode: () => ipcRenderer.invoke("get-app-mode"),
  getServerUrl: () => ipcRenderer.invoke("get-server-url"),
  getLocalIp: () => ipcRenderer.invoke("get-local-ip"),
  getStoreValue: (key) => ipcRenderer.invoke("get-store-val", key),
  setStoreValue: (key, val) => ipcRenderer.invoke("set-store-val", key, val),

  // ✅ NEW CONNECTION METHODS
  getNetworkDetails: () => ipcRenderer.invoke("get-network-details"),
  setManualServer: (url) => ipcRenderer.invoke("set-manual-server", url),
  getManualServer: () => ipcRenderer.invoke("get-manual-server"),

  // ✅ CLOUD SYNC
  connectCloudSync: (businessId) =>
    ipcRenderer.invoke("connect-cloud-sync", businessId),
  disconnectCloudSync: () => ipcRenderer.invoke("disconnect-cloud-sync"),
  getCloudSyncStatus: () => ipcRenderer.invoke("get-cloud-sync-status"),
  onCloudSyncStatus: (callback) =>
    ipcRenderer.on("cloud-sync-status-changed", (event, status) =>
      callback(status),
    ),

  // --- WHATSAPP ---
  openExternalUrl: (url) => ipcRenderer.invoke("open-external-url", url),
  getWhatsAppStatus: () => ipcRenderer.invoke("whatsapp-get-status"),
  sendWhatsAppMessage: (phone, message, category) =>
    ipcRenderer.invoke("whatsapp-send-message", { phone, message, category }),
  onWhatsAppUpdate: (callback) =>
    ipcRenderer.on("whatsapp-status", (event, data) => callback(data)),
  sendWhatsAppInvoicePdf: (payload) =>
    ipcRenderer.invoke("whatsapp-send-invoice-pdf", payload),
  // ✅ Added Helper for Customer Ledger
  sendWhatsAppCustomerLedger: (payload) =>
    ipcRenderer.invoke("whatsapp-customer-ledger", payload),
  getWhatsAppSettings: () => ipcRenderer.invoke("whatsapp-get-settings"),
  saveWhatsAppSettings: (data) =>
    ipcRenderer.invoke("whatsapp-save-settings", data),
  testWhatsAppOfficial: (credentials) =>
    ipcRenderer.invoke("whatsapp-test-official", credentials),
  testWhatsAppMsg91: (credentials) =>
    ipcRenderer.invoke("whatsapp-test-msg91", credentials),
  openMsg91EmbeddedSignup: () =>
    ipcRenderer.invoke("whatsapp-open-msg91-signup"),
  onMsg91SignupCaptured: (callback) =>
    ipcRenderer.on("msg91-signup-captured", (_event, data) => callback(data)),
  getWhatsAppAnalytics: (days) =>
    ipcRenderer.invoke("whatsapp-get-analytics", days),
  getWhatsAppTemplates: (category) =>
    ipcRenderer.invoke("whatsapp-get-templates", category),
  saveWhatsAppTemplate: (data) =>
    ipcRenderer.invoke("whatsapp-save-template", data),
  deleteWhatsAppTemplate: (id) =>
    ipcRenderer.invoke("whatsapp-delete-template", id),
  setDefaultWhatsAppTemplate: (id, category) =>
    ipcRenderer.invoke("whatsapp-set-default-template", { id, category }),
  verifyMetaTemplates: () =>
    ipcRenderer.invoke("whatsapp-verify-meta-templates"),
  registerAllWhatsAppTemplates: () =>
    ipcRenderer.invoke("whatsapp-register-all-templates"),
  registerSingleWhatsAppTemplate: (id) =>
    ipcRenderer.invoke("whatsapp-register-single-template", id),
  verifySingleWhatsAppTemplate: (id) =>
    ipcRenderer.invoke("whatsapp-verify-single-template", id),

  // --- AUTH & UTILS ---
  loginAdmin: (password) => ipcRenderer.invoke("login-admin", password),
  selectDirectory: () => ipcRenderer.invoke("dialog:open-directory"),

  uploadInvoiceToDrive: (invoiceData) =>
    ipcRenderer.invoke("upload-invoice-to-drive", invoiceData),

  getGDriveStatus: () => ipcRenderer.invoke("gdrive-status"),
  loginGDrive: () => ipcRenderer.invoke("gdrive-login"),
  onGDriveConnected: (callback) => ipcRenderer.on("gdrive-connected", callback),
  getMachineId: () => ipcRenderer.invoke("get-machine-id"),
  getGDriveTokenExpiry: () => ipcRenderer.invoke("get-gdrive-token-expiry"),
  checkGDriveTokenExpiry: () => ipcRenderer.invoke("check-gdrive-token-expiry"),
  onGDriveTokenExpiring: (callback) =>
    ipcRenderer.on("gdrive-token-expiring", (event, data) => callback(data)),
  onGDriveTokenExpired: (callback) =>
    ipcRenderer.on("gdrive-token-expired", callback),
  minimizeApp: () => ipcRenderer.send("app-minimize"),
  maximizeApp: () => ipcRenderer.send("app-maximize"),
  closeApp: () => ipcRenderer.send("app-close"),
  requestCloseApp: () => ipcRenderer.send("app-request-close"),
  onRequestAppClose: (callback) => {
    ipcRenderer.removeAllListeners("app-request-close");
    ipcRenderer.on("app-request-close", () => callback());
  },
  openInNewTab: (route) => ipcRenderer.invoke("tabs:create", route),
  onToggleNavMenu: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("toggle-nav-menu", handler);
    return () => ipcRenderer.removeListener("toggle-nav-menu", handler);
  },
  onNavigateRoute: (callback) => {
    const handler = (_event, route) => callback(route);
    ipcRenderer.on("navigate-route", handler);
    return () => ipcRenderer.removeListener("navigate-route", handler);
  },
  onOpenGateway: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("open-gateway", handler);
    return () => ipcRenderer.removeListener("open-gateway", handler);
  },
  getAuthSession: () => ipcRenderer.invoke("auth:get-session"),
  setAuthSession: (sessionData) => ipcRenderer.invoke("auth:set-session", sessionData),
  sendAuthActivity: () => ipcRenderer.send("auth:activity"),
  onAuthSessionUpdated: (callback) => {
    const handler = (_event, sessionData) => callback(sessionData);
    ipcRenderer.on("auth-session-updated", handler);
    return () => ipcRenderer.removeListener("auth-session-updated", handler);
  },
  onAuthActivityPing: (callback) => {
    const handler = (_event, ts) => callback(ts);
    ipcRenderer.on("auth-activity-ping", handler);
    return () => ipcRenderer.removeListener("auth-activity-ping", handler);
  },
  launchMainApp: () => ipcRenderer.invoke("launch-main-app"),

  // ✅ UPDATER NAMESPACE
  updater: {
    checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
    restartApp: () => ipcRenderer.invoke("restart-app"),
    getAppVersion: () => ipcRenderer.invoke("get-app-version"),
    onUpdateAvailable: (callback) =>
      ipcRenderer.on("update-available", (_event, info) => callback(info)),
    onUpdateNotAvailable: (callback) =>
      ipcRenderer.on("update-not-available", (_event, info) => callback(info)),
    onUpdateError: (callback) =>
      ipcRenderer.on("update-error", (_event, error) => callback(error)),
    onDownloadProgress: (callback) =>
      ipcRenderer.on("update-progress", (_event, progressObj) =>
        callback(progressObj),
      ),
    onUpdateDownloaded: (callback) =>
      ipcRenderer.on("update-downloaded", (_event, info) => callback(info)),
    removeAllListeners: (channel) => {
      const validChannels = [
        "update-available",
        "update-not-available",
        "update-progress",
        "update-downloaded",
        "update-error",
      ];
      if (validChannels.includes(channel)) {
        ipcRenderer.removeAllListeners(channel);
      }
    },
  },
});

window.console = {
  ...originalConsole,
  log: (...args) => {
    originalConsole.log(...args);
    ipcRenderer.send("log", { level: "info", data: args });
  },
  info: (...args) => {
    originalConsole.info(...args);
    ipcRenderer.send("log", { level: "info", data: args });
  },
  warn: (...args) => {
    originalConsole.warn(...args);
    ipcRenderer.send("log", { level: "warn", data: args });
  },
  error: (...args) => {
    originalConsole.error(...args);
    ipcRenderer.send("log", { level: "error", data: args });
  },
};
