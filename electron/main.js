/**
 * ===================================================================
 * Main Electron Process (main.js)
 * ===================================================================
 */

// 1. MODULE IMPORTS
// ===============================================================
const { app, BrowserWindow, ipcMain, Menu, net, protocol } = require("electron");
app.setName("Kosh");

const os = require("os");
const path = require("path");
const fs = require("fs");
const { mainLogger, rendererLogger } = require("./logger.js"); // ✅ Import separate loggers
const xlsx = require("xlsx");
const { Bonjour } = require("bonjour-service");
const http = require("http");

const {
  getAuthUrl,
  handleAuthCallback,
  uploadBackup,
  isConnected,
} = require("./googleDriveService.js");
const { initializeLicenseHandlers } = require("./ipc/licenseHandlers.js");
const { createPrintWindow } = require("./printLabel.js");
const { printInvoice } = require("./invoicePrinter.js");
const { generateExcelReport } = require("./generateExcelReport.js");
const { createInvoiceHTML } = require("./invoiceTemplate.js");
const { copyProductImage, copyLogoImage } = require("./handleImageCopy.js");
const { createShippingLabelHTML } = require("./shippingLabelTemplate.js");
const { printShippingLabel } = require("./shippingLabelPrinter.js");
const { checkAppLicense } = require("../backend/services/licenseService.mjs");
const { createNonGstReceiptHTML } = require("./nonGstReceiptTemplate.js");
const { printNonGstReceipt } = require("./nonGstPrinter.js");
const { printBulkLabels } = require("./bulkLabelPrinter.js");
const {
  getCustomerLedger,
} = require("../backend/repositories/customerRepository.mjs");
const { createCustomerLedgerHTML } = require("./customerLedgerTemplate.js");
const {
  getNonGstSalesForPDFExport,
  getNonGstSaleItemsForExport,
} = require("../backend/repositories/nonGstSalesRepository.mjs");
const {
  initializeWhatsApp,
  sendWhatsAppMessage,
  getWhatsAppStatus,
  sendWhatsAppPdf,
} = require("./whatsappService");
const { initializeUpdater } = require("./updater.js");
const { TabManager } = require("./tabManager.js");
// ✅ Import new Connection Handlers
const {
  registerConnectionHandlers,
  loadManualConfigSync,
} = require("./ipc/connectionHandlers.js");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "app-image",
    privileges: {
      secure: true,
      standard: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
const config = require("./config.js");
app.disableHardwareAcceleration();

// ✅ Register custom URI scheme
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient("kosh", process.execPath, [
      path.resolve(process.argv[1]),
    ]);
  }
} else {
  app.setAsDefaultProtocolClient("kosh");
}

app.commandLine.appendSwitch("ignore-certificate-errors");
app.commandLine.appendSwitch("allow-insecure-localhost", "true");

const dbPath = config.paths.database;
let lastKnownServerUrl = null;
let lastKnownAppMode = config.isClientMode ? "client" : "server";
let mainWindow = null;
let tabManager = null;
let licenseWin = null;
let isQuitting = false;

const { startServer, shutdownBackend } = require("../backend/index.mjs");
const {
  getExportableSalesData,
  getSalesForPDFExport,
} = require("../backend/repositories/salesRepository.mjs");
const {
  getAllCategories,
} = require("../backend/repositories/categoryRepository.mjs");
const { machineIdSync } = require("node-machine-id");

// ✅ HANDLE RENDERER LOGS (Frontend console logs)
ipcMain.on("log", (event, { level, data }) => {
  // If data is an array, join it, otherwise just stringify
  const message = Array.isArray(data)
    ? data
        .map((item) => (typeof item === "object" ? JSON.stringify(item) : item))
        .join(" ")
    : data;

  // Only write warn and error to the log file to prevent bloat
  if (level === "error" || level === "warn") {
    if (rendererLogger[level]) {
      rendererLogger[level](message);
    } else {
      rendererLogger.error(message);
    }
  } else {
    // Just write to terminal for info/log
    console.log(`[RENDERER] ${message}`);
  }
});

function createLicenseWindow() {
  licenseWin = new BrowserWindow({
    minWidth: 1100,
    minHeight: 700,
    width: 1280,
    height: 800,
    resizable: true,
    autoHideMenuBar: true,
    title: "Activate KOSH",
    webPreferences: { preload: path.join(__dirname, "preload.js") },
  });
  licenseWin.webContents.on("did-finish-load", () => {
    licenseWin.webContents.send("set-app-mode", "server");
  });
  const licenseUrl = config.isDev
    ? "http://localhost:5173/#/license"
    : `file://${path.join(__dirname, "..", "dist", "index.html")}#/license`;
  licenseWin.loadURL(licenseUrl);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "KOSH - Inventory Management",
    icon: path.join(__dirname, "..", "assets", "icon.png"),
    minWidth: 1100,
    minHeight: 700,
    width: 1280,
    height: 800,
    backgroundColor: "#f5f3f0",
    show: false,

    // ✅ 1. DISABLE SYSTEM FRAME
    frame: false,

    webPreferences: {
      preload: path.join(__dirname, "tabbarPreload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      devTools: config.isDev,
    },
  });

  mainWindow.removeMenu();
  Menu.setApplicationMenu(null);
  mainWindow.maximize();

  // Initialize Multi-Tab WebContentsView Manager
  tabManager = new TabManager({
    mainWindow,
    config,
    getAppMode: () => (config.isClientMode ? "client" : "server"),
    getLastKnownServerUrl: () => lastKnownServerUrl,
    mainLogger,
  });

  mainWindow.webContents.on(
    "did-fail-load",
    (event, errorCode, errorDescription) => {
      mainLogger.error(
        "❌ FAILED TO LOAD:",
        errorDescription,
        "(Code: " + errorCode + ")",
      );
    },
  );

  mainWindow.webContents.on("did-finish-load", () => {
    mainWindow.show();
    mainLogger.info("Did finish load TabBar shell");
    mainLogger.info("INTIALIZING WHATSAPP");
    initializeWhatsApp(mainWindow);

    // Spawn the initial primary workspace tab
    if (tabManager && tabManager.tabOrder.length === 0) {
      tabManager.createTab("/", true);
    }

    const appMode = config.isClientMode ? "client" : "server";
    mainWindow.webContents.send("set-app-mode", appMode);

    if (lastKnownServerUrl) {
      mainWindow.webContents.send("set-server-url", lastKnownServerUrl);
    }

    [0, 500, 1500, 3000].forEach((delay) =>
      setTimeout(() => {
        if (!mainWindow.isDestroyed())
          mainWindow.webContents.send("set-app-mode", appMode);
      }, delay),
    );
  });

  mainWindow.loadFile(path.join(__dirname, "tabbar.html"));

  mainWindow.once("ready-to-show", () => {
    initializeUpdater(mainWindow);
  });
}

app.whenReady().then(async () => {
  mainLogger.info("🟢 App is ready. User data path:", app.getPath("userData"));

  protocol.handle("app-image", (request) => {
    const url = request.url.replace("app-image://", "");
    // Decode the URL (in case of spaces or special chars)
    const decodedUrl = decodeURIComponent(url);

    // Construct the full path to the file in userData
    // Your frontend sends: app-image://images/products/filename.jpg
    // This becomes: C:\Users\...\AppData\Roaming\YourApp\images\products\filename.jpg
    const filePath = path.join(app.getPath("userData"), decodedUrl);

    // Return the file response
    return net.fetch("file:///" + filePath);
  });

  // Register license handlers early
  initializeLicenseHandlers();

  if (config.isClientMode) {
    createWindow();

    // ✅ 1. Check for Manual Configuration FIRST
    const manualServer = loadManualConfigSync();

    if (manualServer) {
      mainLogger.info("🔵 Using Manual Server URL:", manualServer);
      lastKnownServerUrl = manualServer;

      // Retry sending to window a few times to ensure it receives it after load
      [0, 500, 1500, 3000].forEach((delay) =>
        setTimeout(() => {
          if (mainWindow && !mainWindow.isDestroyed())
            mainWindow.webContents.send("set-server-url", manualServer);
        }, delay),
      );
    } else {
      // ✅ 2. Fallback to Bonjour Discovery
      mainLogger.info("🔵 Starting Bonjour Discovery...");
      const bonjour = new Bonjour();
      const browser = bonjour.find({ type: "http" }, (service) => {
        if (service.name === "KOSH-Main-Server") {
          const serverUrl = `http://${service.host}:${service.port}`;
          lastKnownServerUrl = serverUrl;
          mainLogger.info("🔵 Bonjour discovered server:", serverUrl);

          [0, 500, 1500, 3000].forEach((delay) =>
            setTimeout(() => {
              if (mainWindow && !mainWindow.isDestroyed())
                mainWindow.webContents.send("set-server-url", serverUrl);
            }, delay),
          );
          browser.stop();
        }
      });
    }
  } else {
    // Server Mode Startup
    let serverStarted = false;
    try {
      startServer(dbPath, app.getPath("userData"));
      serverStarted = true;
    } catch (err) {
      mainLogger.error(
        "[CRITICAL] Backend failed to start (ignoring for fresh install):",
        err,
      );
    }

    let licenseStatus = { status: "invalid" };
    try {
      licenseStatus = await checkAppLicense();
    } catch (e) {
      mainLogger.warn(
        "License check failed (expected on fresh install):",
        e.message,
      );
    }

    if (
      serverStarted &&
      (licenseStatus.status === "valid" ||
        licenseStatus.status === "grace_period")
    ) {
      createWindow();
    } else {
      createLicenseWindow();
    }
  }

  ipcMain.handle("launch-main-app", () => {
    mainLogger.info("👉 License Validated. Swapping to Main Window...");

    // Create the main dashboard window
    createWindow();

    // Close the license window if it exists
    if (licenseWin && !licenseWin.isDestroyed()) {
      licenseWin.close();
    }
    return { success: true };
  });

  // Register grouped IPC handlers (use getters for dynamic values)
  const { registerCoreHandlers } = require("./ipc/coreHandlers.js");
  const { registerGDriveHandlers } = require("./ipc/gdriveHandlers.js");
  const { registerFileDialogHandlers } = require("./ipc/fileDialogHandlers.js");
  const { registerBackupHandlers } = require("./ipc/backupHandlers.js");
  const { registerPrintHandlers } = require("./ipc/printHandlers.js");
  const { registerExportHandlers } = require("./ipc/exportHandlers.js");
  const { registerWhatsAppHandlers } = require("./ipc/whatsappHandlers.js");
  const { registerTemplateHandlers } = require("./ipc/templateHandlers.js");
  const { registerLabelHandlers } = require("./labelHandlers.js");

  registerCoreHandlers(ipcMain, {
    getLastKnownServerUrl: () => lastKnownServerUrl,
    getAppMode: () => lastKnownAppMode,
    mainWindow,
  });

  // ✅ Register the new Connection Handlers
  registerConnectionHandlers(ipcMain, mainWindow);

  registerGDriveHandlers(ipcMain, { mainWindow });
  registerFileDialogHandlers(ipcMain, { mainWindow });
  registerBackupHandlers(ipcMain, { dbPath, app });
  registerPrintHandlers(ipcMain, { mainWindow });
  registerExportHandlers(ipcMain, { mainWindow });
  registerWhatsAppHandlers(ipcMain);
  registerTemplateHandlers(ipcMain);
  registerLabelHandlers(ipcMain);
});

// Single Instance - Focus window if second instance launched
app.on("second-instance", (event, commandLine, workingDirectory) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else if (licenseWin) {
    if (licenseWin.isMinimized()) licenseWin.restore();
    licenseWin.focus();
  }

  // ✅ Handle kosh:// URI scheme arguments from second instance
  const uri = commandLine.find((arg) => arg.startsWith("kosh://"));
  if (uri) {
    handleKoshProtocol(uri);
  }
});

// ✅ Handler for custom URI protocol
function handleKoshProtocol(urlStr) {
  try {
    const parsedUrl = new URL(urlStr);
    if (parsedUrl.host === "activate") {
      const key = parsedUrl.searchParams.get("key");
      if (key) {
        if (licenseWin && !licenseWin.isDestroyed()) {
          licenseWin.webContents.send("license-key-received", key);
        } else if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("license-key-received", key);
        }
      }
    }
  } catch (error) {
    mainLogger.error("Failed to parse kosh protocol URL:", error);
  }
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", async (event) => {
  if (isQuitting) {
    return;
  }
  event.preventDefault();

  if (!config.isClientMode) {
    mainLogger.info("--- Application Shutting Down ---");

    // 1. Google Drive Auto Backup
    try {
      const { isConnected, uploadBackup } = require("./googleDriveService.js");
      if (isConnected()) {
        const date = new Date().toISOString().split("T")[0];
        const backupFileName = `KOSH-Backup-${date}.db`;
        mainLogger.info("[GDRIVE] Uploading backup...");
        await uploadBackup(dbPath, backupFileName);
        mainLogger.info("[GDRIVE] Upload complete.");
      } else {
        mainLogger.info("[GDRIVE] Not connected. Skipping backup.");
      }
    } catch (error) {
      mainLogger.error("[GDRIVE] Error:", error.message || error);
    }

    // 2. Local Auto Backup
    try {
      const { runLocalAutoBackup } = require("./localBackupService.js");
      await runLocalAutoBackup();
    } catch (err) {
      mainLogger.error("[LOCAL AUTO-BACKUP] Error:", err.message || err);
    }

    // Finally Shutdown Backend
    try {
      shutdownBackend();
    } catch (error) {
      mainLogger.error("[SHUTDOWN] Error during shutdown:", error);
    } finally {
      isQuitting = true;
      app.quit();
    }
  } else {
    isQuitting = true;
    app.quit();
  }
});

ipcMain.on("app-minimize", () => mainWindow?.minimize());
ipcMain.on("app-maximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.removeMenu();
  Menu.setApplicationMenu(null);
  mainWindow.maximize();
  }
});
ipcMain.on("app-request-close", () => {
  if (tabManager && tabManager.getActiveWebContents()) {
    tabManager.sendToActiveTab("app-request-close");
  } else if (mainWindow) {
    mainWindow.close();
  }
});
ipcMain.on("app-close", () => {
  if (tabManager) {
    tabManager.destroyAll();
  }
  mainWindow?.close();
});

// Multi-Tab Workspace IPC Handlers
ipcMain.handle("tabs:get-all", () => {
  return tabManager
    ? tabManager._serializeTabs()
    : { tabs: [], activeTabId: null };
});
ipcMain.handle("tabs:create", (_event, initialRoute) => {
  return tabManager?.createTab(initialRoute || "/dashboard", true);
});
ipcMain.handle("tabs:switch", (_event, tabId) => {
  return tabManager?.switchTab(tabId);
});
ipcMain.handle("tabs:close", (_event, tabId) => {
  return tabManager?.closeTab(tabId);
});
ipcMain.handle("tabs:duplicate", (_event, tabId) => {
  return tabManager?.duplicateTab(tabId);
});
ipcMain.on("tabs:toggle-nav-menu", () => {
  tabManager?.sendToActiveTab("toggle-nav-menu");
});
ipcMain.on("tabs:navigate-active", (_event, route) => {
  if (route) {
    tabManager?.sendToActiveTab("navigate-route", route);
    tabManager?.focusActiveTab();
  }
});

// In-Memory Auth Session IPC (persists across tabs during run, wipes on app restart)
ipcMain.handle("auth:get-session", () => {
  return tabManager ? tabManager.getAuthSession() : null;
});
ipcMain.handle("auth:set-session", (_event, sessionData) => {
  return tabManager ? tabManager.setAuthSession(sessionData) : null;
});
ipcMain.on("auth:activity", () => {
  tabManager?.notifyAuthActivity();
});

module.exports = {};
