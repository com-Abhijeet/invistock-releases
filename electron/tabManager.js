const { WebContentsView } = require("electron");
const path = require("path");

const TAB_BAR_HEIGHT = 42;

/**
 * Maps a hash route path (e.g. "/billing", "/purchases", "/dashboard")
 * to a human-readable tab title and icon.
 */
function resolveRouteMeta(urlOrRoute = "") {
  let route = String(urlOrRoute || "").trim();
  const hashIdx = route.indexOf("#");
  if (hashIdx !== -1) {
    route = route.slice(hashIdx + 1);
  }
  const qIdx = route.indexOf("?");
  if (qIdx !== -1) {
    route = route.slice(0, qIdx);
  }
  if (!route.startsWith("/")) {
    route = "/" + route;
  }

  const clean = route.toLowerCase();

  const ROUTE_MAP = [
    { match: "/billing", title: "Sales POS", icon: "pos" },
    { match: "/ng-sales-pos", title: "Non-GST POS", icon: "pos" },
    { match: "/ng-sales", title: "Non-GST Sales", icon: "file" },
    { match: "/sales-history", title: "Sales Register", icon: "file" },
    { match: "/sales/history", title: "Sales Register", icon: "file" },
    { match: "/quotations", title: "Quotations Register", icon: "file" },
    { match: "/sales-order-list", title: "Sales Orders List", icon: "file" },
    { match: "/sales-order", title: "Generate Sales Order", icon: "file" },
    { match: "/sales-orders/new", title: "New Sales Order", icon: "file" },
    { match: "/sales-orders", title: "Sales Orders", icon: "file" },
    { match: "/sales", title: "Sales Analytics", icon: "analytics" },
    { match: "/purchase-history", title: "Purchase Register", icon: "file" },
    { match: "/purchases/history", title: "Purchase Register", icon: "file" },
    {
      match: "/purchase-dashboard",
      title: "Purchase Analytics",
      icon: "analytics",
    },
    { match: "/purchase", title: "Purchase Voucher", icon: "purchase" },
    { match: "/purchases", title: "Purchase Voucher", icon: "purchase" },
    {
      match: "/inventory-dashboard",
      title: "Inventory Dashboard",
      icon: "inventory",
    },
    { match: "/inventory", title: "Stock Summary", icon: "inventory" },
    { match: "/adjustments", title: "Stock Adjustments", icon: "inventory" },
    { match: "/tracker", title: "Batch/Serial Tracker", icon: "inventory" },
    {
      match: "/stock-restock",
      title: "Stock Reorder Advice",
      icon: "inventory",
    },
    {
      match: "/product-abc-page",
      title: "Stock ABC Analysis",
      icon: "analytics",
    },
    { match: "/dashboard", title: "Executive Dashboard", icon: "dashboard" },
    { match: "/accounting", title: "Accounting", icon: "accounting" },
    { match: "/daybook", title: "Day Book", icon: "file" },
    { match: "/transactions", title: "Payment Register", icon: "accounting" },
    { match: "/expenses", title: "Expenses", icon: "accounting" },
    { match: "/products/batches", title: "Product Batches", icon: "products" },
    {
      match: "/products/variants",
      title: "Product Variants",
      icon: "products",
    },
    { match: "/products", title: "Stock Register", icon: "products" },
    { match: "/categories", title: "Stock Groups", icon: "products" },
    {
      match: "/stock-adjustments",
      title: "Stock Adjustments",
      icon: "inventory",
    },
    { match: "/smart-restock", title: "Smart Restock", icon: "inventory" },
    { match: "/dead-stock", title: "Dead Stock", icon: "inventory" },
    { match: "/expiry-report", title: "Expiry Report", icon: "inventory" },
    { match: "/abc-analysis", title: "ABC Analysis", icon: "analytics" },
    {
      match: "/customer-analytics",
      title: "Customer Dashboard",
      icon: "customers",
    },
    {
      match: "/customers/analytics",
      title: "Customer Analytics",
      icon: "customers",
    },
    {
      match: "/customers/accounts",
      title: "Outstandings Register",
      icon: "customers",
    },
    {
      match: "/customers/pending-bills",
      title: "Pending Bills",
      icon: "customers",
    },
    {
      match: "/customers/messaging",
      title: "Customer Messaging",
      icon: "customers",
    },
    { match: "/customer/", title: "Customer Ledger", icon: "customers" },
    { match: "/customers", title: "Customer Register", icon: "customers" },
    { match: "/suppliers", title: "Supplier Register", icon: "suppliers" },
    { match: "/employees", title: "Employees", icon: "customers" },
    { match: "/gst-report", title: "GST Reports", icon: "accounting" },
    { match: "/gst", title: "GST Reports", icon: "accounting" },
    { match: "/access-logs", title: "Access Logs", icon: "settings" },
    { match: "/tally-config", title: "Tally Config", icon: "accounting" },
    { match: "/tally", title: "Tally Sync", icon: "accounting" },
    { match: "/business-settings", title: "Kosh Business", icon: "settings" },
    { match: "/whatsapp", title: "WhatsApp Hub", icon: "customers" },
    { match: "/settings", title: "Settings", icon: "settings" },
    { match: "/users", title: "User Management", icon: "settings" },
    { match: "/connections", title: "Network Setup", icon: "settings" },
    { match: "/about", title: "Gateway of KOSH", icon: "gateway" },
    { match: "/", title: "Gateway of KOSH", icon: "gateway" },
  ];

  for (const item of ROUTE_MAP) {
    if (
      clean === item.match ||
      (item.match !== "/" && clean.startsWith(item.match))
    ) {
      return { route, title: item.title, icon: item.icon };
    }
  }

  return { route, title: "KOSH Workspace", icon: "file" };
}

class TabManager {
  constructor({
    mainWindow,
    config,
    getAppMode,
    getLastKnownServerUrl,
    mainLogger,
  }) {
    this.mainWindow = mainWindow;
    this.config = config;
    this.getAppMode = getAppMode;
    this.getLastKnownServerUrl = getLastKnownServerUrl;
    this.mainLogger = mainLogger;

    this.tabs = new Map(); // id -> { id, title, icon, route, view }
    this.tabOrder = []; // ordered array of tabIds
    this.activeTabId = null;
    this.counter = 0;
    this.authSession = null; // In-memory auth session (wipes automatically on app restart)

    this._bindWindowEvents();
  }

  _bindWindowEvents() {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;

    const resizeHandler = () => {
      this.updateActiveViewBounds();
    };

    this.mainWindow.on("resize", resizeHandler);
    this.mainWindow.on("maximize", resizeHandler);
    this.mainWindow.on("unmaximize", resizeHandler);
    this.mainWindow.on("enter-full-screen", resizeHandler);
    this.mainWindow.on("leave-full-screen", resizeHandler);

    // Handle keyboard shortcuts when focus is on the top tabbar itself
    this.mainWindow.webContents.on("before-input-event", (event, input) => {
      this._handleShortcutInput(event, input);
    });

    // Forward any mainWindow.webContents.send(channel, ...args) calls from existing services
    // (WhatsApp, Updater, GDrive, Export Progress, Server URL, etc.) to all open tabs!
    const rawSend = this.mainWindow.webContents.send.bind(
      this.mainWindow.webContents,
    );
    this._rawTabBarSend = rawSend;
    this.mainWindow.webContents.send = (channel, ...args) => {
      rawSend(channel, ...args);
      if (channel !== "tabs:updated") {
        this.broadcastToAllTabs(channel, ...args);
      }
    };
  }

  _buildAppUrl(initialRoute = "/") {
    const cleanRoute = initialRoute.startsWith("/")
      ? initialRoute
      : `/${initialRoute}`;

    if (this.config.isDev) {
      return `http://localhost:5173/#${cleanRoute}`;
    }
    const indexPath = path
      .join(__dirname, "..", "dist", "index.html")
      .replace(/\\/g, "/");
    return `file:///${indexPath}#${cleanRoute}`;
  }

  updateActiveViewBounds() {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    if (!this.activeTabId) return;

    const activeTab = this.tabs.get(this.activeTabId);
    if (!activeTab || !activeTab.view) return;

    const contentBounds = this.mainWindow.getContentBounds();
    const width = Math.max(0, contentBounds.width);
    const height = Math.max(0, contentBounds.height - TAB_BAR_HEIGHT);

    activeTab.view.setBounds({
      x: 0,
      y: TAB_BAR_HEIGHT,
      width,
      height,
    });
  }

  _serializeTabs() {
    const list = this.tabOrder
      .map((id) => this.tabs.get(id))
      .filter(Boolean)
      .map((t) => ({
        id: t.id,
        title: t.title,
        icon: t.icon,
        route: t.route,
      }));

    return {
      tabs: list,
      activeTabId: this.activeTabId,
    };
  }

  _notifyTabBar() {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return;
    const payload = this._serializeTabs();
    try {
      const sendFn =
        this._rawTabBarSend ||
        this.mainWindow.webContents.send.bind(this.mainWindow.webContents);
      sendFn("tabs:updated", payload);
    } catch (e) {}
  }

  _handleShortcutInput(event, input) {
    if (input.type !== "keyDown") return;

    const ctrlOrCmd = input.control || input.meta;

    // Ctrl+T -> Open New Tab
    if (
      ctrlOrCmd &&
      !input.shift &&
      !input.alt &&
      input.key.toLowerCase() === "t"
    ) {
      event.preventDefault();
      this.createTab("/dashboard");
      return;
    }

    // Ctrl+W -> Close Current Tab (if > 1 tab)
    if (
      ctrlOrCmd &&
      !input.shift &&
      !input.alt &&
      input.key.toLowerCase() === "w"
    ) {
      if (this.tabOrder.length > 1 && this.activeTabId) {
        event.preventDefault();
        this.closeTab(this.activeTabId);
      }
      return;
    }

    // Ctrl+Tab / Ctrl+Shift+Tab -> Cycle Tabs
    if (ctrlOrCmd && input.key === "Tab") {
      event.preventDefault();
      if (this.tabOrder.length <= 1) return;
      const curIdx = this.tabOrder.indexOf(this.activeTabId);
      if (curIdx === -1) return;
      const nextIdx = input.shift
        ? (curIdx - 1 + this.tabOrder.length) % this.tabOrder.length
        : (curIdx + 1) % this.tabOrder.length;
      this.switchTab(this.tabOrder[nextIdx]);
      return;
    }

    // Alt+G -> Toggle Gateway of KOSH Quick Jump (prevents Windows Alt menu hijack)
    if (
      input.alt &&
      !input.control &&
      !input.meta &&
      !input.shift &&
      (input.code === "KeyG" || input.key.toLowerCase() === "g")
    ) {
      event.preventDefault();
      this.sendToActiveTab("open-gateway");
      return;
    }

    // Ctrl+1 .. Ctrl+9 -> Jump to Tab 1..9
    if (ctrlOrCmd && !input.shift && !input.alt && /^[1-9]$/.test(input.key)) {
      const idx = parseInt(input.key, 10) - 1;
      if (idx >= 0 && idx < this.tabOrder.length) {
        event.preventDefault();
        this.switchTab(this.tabOrder[idx]);
      }
      return;
    }
  }

  createTab(initialRoute = "/", switchImmediately = true) {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return null;

    const tabId = `tab-${++this.counter}`;
    const meta = resolveRouteMeta(initialRoute);

    const view = new WebContentsView({
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        nodeIntegration: false,
        contextIsolation: true,
        devTools: this.config.isDev,
      },
    });

    const tabEntry = {
      id: tabId,
      title: meta.title,
      icon: meta.icon,
      route: meta.route,
      view,
    };

    this.tabs.set(tabId, tabEntry);
    this.tabOrder.push(tabId);

    // Sync App Mode & Server URL when tab finishes loading
    view.webContents.on("did-finish-load", () => {
      const appMode = this.getAppMode ? this.getAppMode() : "server";
      const serverUrl = this.getLastKnownServerUrl
        ? this.getLastKnownServerUrl()
        : null;

      const sendInitState = () => {
        if (view.webContents.isDestroyed()) return;
        view.webContents.send("set-app-mode", appMode);
        if (serverUrl) {
          view.webContents.send("set-server-url", serverUrl);
        }
        if (this.authSession) {
          view.webContents.send("auth-session-updated", this.authSession);
        }
      };

      sendInitState();
      [400, 1200].forEach((delay) => setTimeout(sendInitState, delay));
    });

    // Automatically update Tab Title & Icon when the user navigates inside the tab
    const handleUrlUpdate = (_event, url) => {
      const updatedMeta = resolveRouteMeta(url);
      const changed =
        tabEntry.route !== updatedMeta.route ||
        tabEntry.title !== updatedMeta.title ||
        tabEntry.icon !== updatedMeta.icon;
      tabEntry.route = updatedMeta.route;
      tabEntry.title = updatedMeta.title;
      tabEntry.icon = updatedMeta.icon;
      if (changed) {
        setImmediate(() => this._notifyTabBar());
      }
    };

    view.webContents.on("did-navigate-in-page", handleUrlUpdate);
    view.webContents.on("did-navigate", handleUrlUpdate);

    // Tab keyboard shortcuts (Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+1..9)
    view.webContents.on("before-input-event", (event, input) => {
      this._handleShortcutInput(event, input);
    });

    const targetUrl = this._buildAppUrl(meta.route);
    view.webContents.loadURL(targetUrl);

    if (switchImmediately) {
      this.switchTab(tabId);
    } else {
      this._notifyTabBar();
    }

    return this._serializeTabs();
  }

  switchTab(tabId) {
    if (!this.mainWindow || this.mainWindow.isDestroyed()) return null;
    const nextTab = this.tabs.get(tabId);
    if (!nextTab) return null;

    // Detach previous active WebContentsView so it cannot receive keyboard/mouse events
    if (this.activeTabId && this.activeTabId !== tabId) {
      const prevTab = this.tabs.get(this.activeTabId);
      if (prevTab && prevTab.view) {
        try {
          this.mainWindow.contentView.removeChildView(prevTab.view);
        } catch (e) {}
      }
    }

    this.activeTabId = tabId;

    try {
      this.mainWindow.contentView.addChildView(nextTab.view);
    } catch (e) {}

    this.updateActiveViewBounds();

    try {
      nextTab.view.webContents.focus();
    } catch (e) {}

    this._notifyTabBar();
    return this._serializeTabs();
  }

  closeTab(tabId) {
    if (this.tabOrder.length <= 1) {
      return this._serializeTabs();
    }

    const tab = this.tabs.get(tabId);
    if (!tab) return this._serializeTabs();

    const idx = this.tabOrder.indexOf(tabId);

    try {
      this.mainWindow.contentView.removeChildView(tab.view);
    } catch (e) {}

    try {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    } catch (e) {}

    this.tabs.delete(tabId);
    this.tabOrder = this.tabOrder.filter((id) => id !== tabId);

    if (this.activeTabId === tabId) {
      const nextIdx = Math.min(idx, this.tabOrder.length - 1);
      const nextTabId = this.tabOrder[nextIdx];
      this.activeTabId = null;
      if (nextTabId) {
        this.switchTab(nextTabId);
      }
    } else {
      this._notifyTabBar();
    }

    return this._serializeTabs();
  }

  duplicateTab(tabId) {
    const source = this.tabs.get(tabId);
    const route = source?.route || "/dashboard";
    return this.createTab(route, true);
  }

  getActiveWebContents() {
    if (!this.activeTabId) return null;
    const active = this.tabs.get(this.activeTabId);
    if (!active || !active.view || active.view.webContents.isDestroyed()) {
      return null;
    }
    return active.view.webContents;
  }

  sendToActiveTab(channel, ...args) {
    const wc = this.getActiveWebContents();
    if (wc) {
      wc.send(channel, ...args);
    }
  }

  focusActiveTab() {
    const wc = this.getActiveWebContents();
    if (wc) {
      try {
        wc.focus();
      } catch (e) {}
    }
  }

  broadcastToAllTabs(channel, ...args) {
    for (const tab of this.tabs.values()) {
      if (tab.view && !tab.view.webContents.isDestroyed()) {
        try {
          tab.view.webContents.send(channel, ...args);
        } catch (e) {}
      }
    }
  }

  setAuthSession(sessionData) {
    this.authSession = sessionData || null;
    this.broadcastToAllTabs("auth-session-updated", this.authSession);
    return this.authSession;
  }

  getAuthSession() {
    return this.authSession;
  }

  notifyAuthActivity() {
    this.broadcastToAllTabs("auth-activity-ping", Date.now());
  }

  destroyAll() {
    for (const tab of this.tabs.values()) {
      try {
        this.mainWindow?.contentView?.removeChildView(tab.view);
      } catch (e) {}
      try {
        if (tab.view && !tab.view.webContents.isDestroyed()) {
          tab.view.webContents.close();
        }
      } catch (e) {}
    }
    this.tabs.clear();
    this.tabOrder = [];
    this.activeTabId = null;
  }
}

module.exports = { TabManager, TAB_BAR_HEIGHT };
