"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  Box,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  useTheme,
  Typography,
  AppBar,
  IconButton,
  Stack,
  Toolbar,
  Tooltip,
  Menu,
  MenuItem,
  Button,
  alpha,
} from "@mui/material";
import {
  User,
  Settings,
  ArrowLeft,
  Menu as MenuIcon,
  ChevronDown,
  Lock,
  LogOut,
  HelpCircle,
  X,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import LowStockNotification from "./layout/LowStockNotification";
import OverduePaymentsNotification from "./layout/OverduePaymentsNotification";
import { getShopData } from "../lib/api/shopService";
import { ShopSetupForm } from "../lib/types/shopTypes";
import { useAuth } from "../context/AuthContext";
import GlobalSearch from "./GlobalSearch";
import KeyboardShortcutsModal from "./KeyboardShortcutModal";

import theme from "../../theme";
import { menuSections } from "../config/menu";
import ExpiringItemsNotification from "./layout/ExpiringItemsNotification";
import CalculatorModal from "./layout/CalculatorModal";
import ActionCenter from "./layout/ActionCenter";
import CheckPrintModal from "./ui/CheckPrintModal";
import GatewayModal from "./navigation/GatewayModal";

const NAV_TUTORIAL_KEY = "kosh_nav_tutorial_v2_seen";

const DAILY_SECTION_TITLES = new Set([
  "Dashboards",
  "Sales Vouchers",
  "Purchase Vouchers",
  "Inventory Books",
  "Accounting Vouchers",
  "Party Ledgers",
]);

const MegaMenuNav = ({ onClose }: { onClose: () => void }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const dailySections = menuSections.filter((s) =>
    DAILY_SECTION_TITLES.has(s.title),
  );
  const moreSections = menuSections.filter(
    (s) => !DAILY_SECTION_TITLES.has(s.title),
  );

  // Auto-expand the "More" sub-section if the user is currently on one of its pages
  const [openMoreGroup, setOpenMoreGroup] = useState<string | null>(() => {
    const activeMore = moreSections.find((s) =>
      s.items.some((item) => item.path === location.pathname),
    );
    return activeMore ? activeMore.title : null;
  });

  const renderMenuItem = (
    item: (typeof menuSections)[number]["items"][number],
  ) => {
    const selected = location.pathname === item.path;
    return (
      <ListItem
        key={item.label}
        disablePadding
        sx={{ display: "block", mb: 0.25 }}
      >
        <ListItemButton
          {...(item.path.startsWith("#")
            ? {
                onClick: () => {
                  window.dispatchEvent(new CustomEvent("trigger-check-print"));
                  onClose();
                },
              }
            : {
                component: Link,
                to: item.path,
                onClick: (e: React.MouseEvent) => {
                  if (
                    (e.ctrlKey || e.metaKey) &&
                    (window as any).electron?.openInNewTab
                  ) {
                    e.preventDefault();
                    (window as any).electron.openInNewTab(item.path);
                  }
                  onClose();
                },
                onAuxClick: (e: React.MouseEvent) => {
                  if (
                    e.button === 1 &&
                    (window as any).electron?.openInNewTab
                  ) {
                    e.preventDefault();
                    (window as any).electron.openInNewTab(item.path);
                    onClose();
                  }
                },
              })}
          selected={selected}
          sx={{
            minHeight: 32,
            px: 0.85,
            py: 0.4,
            borderRadius: "7px",
            color: selected
              ? theme.palette.primary.main
              : theme.palette.text.primary,
            backgroundColor: selected
              ? theme.palette.action.selected
              : "transparent",
            transition: "all 0.14s ease",
            "&:hover": {
              backgroundColor: selected
                ? theme.palette.action.selected
                : theme.palette.action.hover,
              color: theme.palette.primary.main,
              "& .MuiListItemIcon-root": {
                color: theme.palette.primary.main,
              },
              "& .open-in-tab-btn": {
                opacity: 1,
              },
            },
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: 0,
              mr: 1,
              justifyContent: "center",
              color: selected
                ? theme.palette.primary.main
                : theme.palette.text.secondary,
              "& svg": { width: 15, height: 15 },
            }}
          >
            {item.icon}
          </ListItemIcon>
          <ListItemText
            primary={item.label}
            primaryTypographyProps={{
              fontSize: "0.8rem",
              fontWeight: selected ? 700 : 500,
              lineHeight: 1.25,
            }}
          />
          {!item.path.startsWith("#") &&
            Boolean((window as any).electron?.openInNewTab) && (
              <Tooltip
                title="Open in New Tab (Ctrl+Click)"
                placement="top"
                arrow
              >
                <Box
                  component="span"
                  className="open-in-tab-btn"
                  onClick={(e: React.MouseEvent) => {
                    e.preventDefault();
                    e.stopPropagation();
                    (window as any).electron.openInNewTab(item.path);
                    onClose();
                  }}
                  sx={{
                    opacity: 0,
                    ml: 0.5,
                    px: 0.55,
                    py: 0.1,
                    borderRadius: "4px",
                    fontSize: "0.66rem",
                    fontWeight: 700,
                    flexShrink: 0,
                    color: theme.palette.text.secondary,
                    transition: "all 0.14s ease",
                    "&:hover": {
                      bgcolor: alpha(theme.palette.primary.main, 0.12),
                      color: theme.palette.primary.main,
                    },
                  }}
                >
                  +Tab
                </Box>
              </Tooltip>
            )}
        </ListItemButton>
      </ListItem>
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        maxHeight: "calc(100vh - 28px)",
        bgcolor: theme.palette.background.default,
        userSelect: "none",
      }}
    >
      {/* Compact Mega-Menu Header */}
      <Box
        sx={{
          px: { xs: 2, sm: 3 },
          py: 1.25,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: `1px solid ${theme.palette.divider}`,
          bgcolor: theme.palette.background.paper,
        }}
      >
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Button
            onClick={() => {
              navigate("/about");
              onClose();
            }}
            sx={{ minWidth: 0, px: 1, py: 0.25 }}
          >
            <Typography
              variant="subtitle1"
              fontWeight={800}
              color="text.primary"
              sx={{ letterSpacing: "-0.3px" }}
            >
              KOSH Navigation
            </Typography>
          </Button>
          <Typography
            variant="caption"
            color="text.secondary"
            sx={{ display: { xs: "none", sm: "block" } }}
          >
            Click any page to open • Ctrl+Click or +Tab for new tab • Alt+G for
            Quick Jump
          </Typography>
        </Stack>

        <IconButton
          size="small"
          onClick={onClose}
          title="Close Menu (Esc / Ctrl+B)"
        >
          <X size={18} />
        </IconButton>
      </Box>

      {/* Full-Width Side-by-Side Traditional Mega-Menu (6 Daily Columns + 1 More Column) */}
      <Box
        sx={{
          px: { xs: 1.5, sm: 2 },
          py: 2,
          overflowY: "auto",
          overflowX: "auto",
          display: "grid",
          gridTemplateColumns: {
            xs: "repeat(1, 1fr)",
            sm: "repeat(2, 1fr)",
            md: "repeat(4, 1fr)",
            lg: `repeat(${dailySections.length + 1}, minmax(165px, 1fr))`,
          },
          gap: { xs: 1.5, lg: 0 },
          alignItems: "stretch",
        }}
      >
        {dailySections.map((section) => {
          const hasActiveChild = section.items.some(
            (item) => item.path === location.pathname,
          );

          return (
            <Box
              key={section.title}
              sx={{
                px: { xs: 0.5, lg: 1.25 },
                borderRight: {
                  xs: "none",
                  lg: `1px solid ${theme.palette.divider}`,
                },
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  display: "block",
                  px: 0.85,
                  pb: 0.85,
                  fontSize: "0.68rem",
                  fontWeight: 800,
                  color: hasActiveChild
                    ? theme.palette.primary.main
                    : theme.palette.text.secondary,
                  letterSpacing: "0.65px",
                  textTransform: "uppercase",
                }}
              >
                {section.title}
              </Typography>

              <List component="div" disablePadding>
                {section.items.map(renderMenuItem)}
              </List>
            </Box>
          );
        })}

        {/* 7th Column: "More" for Non-Daily Admin / Statutory / Settings / Utilities */}
        <Box sx={{ px: { xs: 0.5, lg: 1.25 } }}>
          <Typography
            variant="caption"
            sx={{
              display: "block",
              px: 0.85,
              pb: 0.85,
              fontSize: "0.68rem",
              fontWeight: 800,
              color: moreSections.some((s) =>
                s.items.some((i) => i.path === location.pathname),
              )
                ? theme.palette.primary.main
                : theme.palette.text.secondary,
              letterSpacing: "0.65px",
              textTransform: "uppercase",
            }}
          >
            More
          </Typography>

          <Stack spacing={0.5}>
            {moreSections.map((section) => {
              const isOpen = openMoreGroup === section.title;
              const hasActiveChild = section.items.some(
                (i) => i.path === location.pathname,
              );

              return (
                <Box key={section.title}>
                  <ListItemButton
                    onClick={() =>
                      setOpenMoreGroup((prev) =>
                        prev === section.title ? null : section.title,
                      )
                    }
                    sx={{
                      minHeight: 32,
                      px: 0.85,
                      py: 0.4,
                      borderRadius: "7px",
                      bgcolor: isOpen
                        ? alpha(theme.palette.primary.main, 0.06)
                        : "transparent",
                      color:
                        isOpen || hasActiveChild
                          ? theme.palette.primary.main
                          : theme.palette.text.primary,
                      "&:hover": {
                        bgcolor: theme.palette.action.hover,
                      },
                    }}
                  >
                    <ListItemText
                      primary={section.title}
                      primaryTypographyProps={{
                        fontSize: "0.8rem",
                        fontWeight: isOpen || hasActiveChild ? 700 : 600,
                      }}
                    />
                    <ChevronDown
                      size={14}
                      style={{
                        transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                        transition: "transform 0.16s ease",
                        opacity: 0.7,
                      }}
                    />
                  </ListItemButton>

                  {isOpen && (
                    <List
                      component="div"
                      disablePadding
                      sx={{
                        pl: 1,
                        mt: 0.25,
                        borderLeft: `2px solid ${alpha(theme.palette.primary.main, 0.25)}`,
                        ml: 1,
                      }}
                    >
                      {section.items.map(renderMenuItem)}
                    </List>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Box>
      </Box>
    </Box>
  );
};

export default function SidebarLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [, setShop] = useState<ShopSetupForm | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const muiTheme = useTheme();

  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isFocusLocked, setIsFocusLocked] = useState(false);

  // Modals
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [checkPrintOpen, setCheckPrintOpen] = useState(false);
  const [gatewayOpen, setGatewayOpen] = useState(false);
  const lastGatewayToggleRef = useRef(0);

  const toggleGateway = () => {
    const now = Date.now();
    if (now - lastGatewayToggleRef.current < 150) return;
    lastGatewayToggleRef.current = now;
    setGatewayOpen((prev) => !prev);
  };
  const [showNavTutorial, setShowNavTutorial] = useState<boolean>(() => {
    try {
      const hasTopMenu = Boolean((window.electron as any)?.onToggleNavMenu);
      return hasTopMenu && localStorage.getItem(NAV_TUTORIAL_KEY) !== "true";
    } catch {
      return false;
    }
  });

  const dismissNavTutorial = () => {
    setShowNavTutorial(false);
    try {
      localStorage.setItem(NAV_TUTORIAL_KEY, "true");
    } catch {}
  };

  // Profile Menu State
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const openMenu = Boolean(anchorEl);

  const navigate = useNavigate();
  const location = useLocation();

  // Trigger window resize event when focus mode changes so Recharts recalculates immediately
  useEffect(() => {
    const timer = setTimeout(() => {
      window.dispatchEvent(new Event("resize"));
    }, 220);
    return () => clearTimeout(timer);
  }, [isFocusMode]);

  useEffect(() => {
    const handleCheckPrintTrigger = () => setCheckPrintOpen(true);
    const handleOpenGatewayTrigger = () => setGatewayOpen(true);
    window.addEventListener("trigger-check-print", handleCheckPrintTrigger);
    window.addEventListener("open-gateway", handleOpenGatewayTrigger);
    const unsubNavMenu = (window.electron as any)?.onToggleNavMenu?.(() => {
      setShowNavTutorial(false);
      try {
        localStorage.setItem(NAV_TUTORIAL_KEY, "true");
      } catch {}
      setMobileOpen((prev) => !prev);
    });
    const unsubNavRoute = (window.electron as any)?.onNavigateRoute?.(
      (route: string) => {
        setMobileOpen(false);
        navigate(route);
      },
    );
    const unsubOpenGateway = (window.electron as any)?.onOpenGateway?.(() => {
      toggleGateway();
    });
    return () => {
      window.removeEventListener(
        "trigger-check-print",
        handleCheckPrintTrigger,
      );
      window.removeEventListener("open-gateway", handleOpenGatewayTrigger);
      if (typeof unsubNavMenu === "function") unsubNavMenu();
      if (typeof unsubNavRoute === "function") unsubNavRoute();
      if (typeof unsubOpenGateway === "function") unsubOpenGateway();
    };
  }, [navigate]);

  useEffect(() => {
    getShopData().then(setShop);
  }, []);

  // Shortcut Handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 0. Navigation Menu Toggle Shortcut: Ctrl+B
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setMobileOpen((prev) => !prev);
        return;
      }

      // 1. Help Shortcut (Shift + ?)
      if (e.key === "?") {
        const activeEl = document.activeElement as HTMLElement | null;
        const isInput =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.getAttribute("contenteditable") === "true");
        if (!isInput) {
          e.preventDefault();
          setShortcutsOpen(true);
          return;
        }
      }

      // 2. Check for Ctrl+Alt+F (Toggle Locked Mode)
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        if (isFocusLocked) {
          setIsFocusLocked(false);
          setIsFocusMode(false);
          toast.success("Focus Mode Unlocked");
        } else {
          setIsFocusMode(true);
          setIsFocusLocked(true);
          toast.success("Focus Mode Locked");
        }
        return;
      }

      // 3. Check for Ctrl+F (Toggle Mode if NOT locked)
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "f" &&
        !e.altKey
      ) {
        e.preventDefault();
        if (isFocusLocked) {
          toast.error("Focus mode is locked. Press Ctrl + Alt + F to exit.");
          return;
        }
        setIsFocusMode((prev) => !prev);
      }

      // 4. Allow Escape to exit focus mode (if NOT locked)
      if (e.key === "Escape" && isFocusMode) {
        if (isFocusLocked) {
          toast.error("Focus mode is locked. Press Ctrl + Alt + F to exit.");
          return;
        }
        setIsFocusMode(false);
      }

      // 5. Gateway of KOSH Quick Jump Shortcut: Alt+G or Ctrl+G anywhere in app
      if (
        (e.altKey || e.ctrlKey || e.metaKey) &&
        (e.code === "KeyG" || e.key.toLowerCase() === "g")
      ) {
        e.preventDefault();
        toggleGateway();
        return;
      }

      // 6. Gateway on Home/About Screen: single 'G' press (when not typing in an input)
      if (
        (e.code === "KeyG" || e.key.toLowerCase() === "g") &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey
      ) {
        const activeEl = document.activeElement as HTMLElement | null;
        const isInput =
          activeEl &&
          (activeEl.tagName === "INPUT" ||
            activeEl.tagName === "TEXTAREA" ||
            activeEl.getAttribute("contenteditable") === "true");
        if (
          !isInput &&
          (location.pathname === "/" || location.pathname === "/about")
        ) {
          e.preventDefault();
          toggleGateway();
          return;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isFocusMode, isFocusLocked, location.pathname]);

  const handleDrawerToggle = () => setMobileOpen(!mobileOpen);

  const handleProfileClick = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleProfileClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = async () => {
    handleProfileClose();
    await logout();
  };

  const handleSettingsClick = () => {
    handleProfileClose();
    navigate("/settings");
  };

  const handleFocusExitClick = () => {
    if (isFocusLocked) {
      toast.error("Focus mode is locked. Press Ctrl + Alt + F to exit.");
      return;
    }
    setIsFocusMode(false);
  };

  const hasElectronTopMenu = Boolean((window.electron as any)?.onToggleNavMenu);

  return (
    <Box
      sx={{
        display: "flex",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        bgcolor: muiTheme.palette.background.paper,
      }}
    >
      {/* Top-Anchored Multi-Column Mega-Menu (triggered by Menu button in Top Tab Bar or Ctrl+B) */}
      {!isFocusMode && (
        <Drawer
          anchor="top"
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          sx={{
            "& .MuiDrawer-paper": {
              width: "100%",
              maxWidth: "100%",
              borderBottomLeftRadius: 12,
              borderBottomRightRadius: 12,
              backgroundColor: muiTheme.palette.background.paper,
              boxSizing: "border-box",
              borderBottom: `1px solid ${muiTheme.palette.divider}`,
              boxShadow: "0 18px 48px rgba(17, 24, 39, 0.16)",
            },
          }}
        >
          <MegaMenuNav onClose={() => setMobileOpen(false)} />
        </Drawer>
      )}

      {/* MAIN CONTENT SHELL (minWidth: 0 ensures flex children & charts never overflow) */}
      <Box
        sx={{
          flexGrow: 1,
          minWidth: 0,
          width: "100%",
          display: "flex",
          flexDirection: "column",
          height: "100vh",
          overflow: "hidden",
          position: "relative",
        }}
      >
        {/* AppBar - HIDDEN IN FOCUS MODE */}
        {!isFocusMode && (
          <AppBar
            position="static"
            elevation={0}
            sx={{
              bgcolor: muiTheme.palette.background.paper,
              color: muiTheme.palette.text.primary,
              borderBottom: `1px solid ${muiTheme.palette.divider}`,
              zIndex: muiTheme.zIndex.drawer + 1,
              flexShrink: 0,
            }}
          >
            <Toolbar
              sx={{
                minHeight: { xs: 54, sm: 62 },
                px: { xs: 1.25, sm: 2, md: 2.5 },
                gap: { xs: 0.75, sm: 1.5 },
                display: "grid",
                gridTemplateColumns: {
                  xs: "auto minmax(0, 1fr) auto",
                  md: "1fr minmax(240px, 460px) 1fr",
                },
                alignItems: "center",
              }}
            >
              {/* Left Side: Navigation & Utils */}
              <Stack
                direction="row"
                alignItems="center"
                spacing={{ xs: 0.5, sm: 1 }}
                sx={{ justifySelf: "start", flexShrink: 0 }}
              >
                <IconButton
                  color="inherit"
                  edge="start"
                  onClick={handleDrawerToggle}
                  sx={{
                    display: hasElectronTopMenu
                      ? { xs: "inline-flex", md: "none" }
                      : "inline-flex",
                  }}
                >
                  <MenuIcon size={20} />
                </IconButton>

                {/* Back Button */}
                <Tooltip title="Go Back">
                  <IconButton
                    size="small"
                    onClick={() => navigate(-1)}
                    sx={{
                      color: muiTheme.palette.text.secondary,
                      "&:hover": { color: muiTheme.palette.primary.main },
                    }}
                  >
                    <ArrowLeft size={19} />
                  </IconButton>
                </Tooltip>

                {/* Utils */}
                <CalculatorModal />

                {/* Help Shortcut Icon */}
                <Tooltip title="Keyboard Shortcuts (?)">
                  <IconButton
                    size="small"
                    onClick={() => setShortcutsOpen(true)}
                    sx={{
                      color: "text.secondary",
                      display: { xs: "none", sm: "inline-flex" },
                    }}
                  >
                    <HelpCircle size={19} />
                  </IconButton>
                </Tooltip>
              </Stack>

              {/* Center: Global Search (Centered in top bar) */}
              <Box
                sx={{
                  justifySelf: "center",
                  width: "100%",
                  minWidth: 0,
                  maxWidth: 460,
                  display: "flex",
                  justifyContent: "center",
                }}
              >
                <GlobalSearch />
              </Box>

              {/* Right Side: Action Center, Alerts & Profile */}
              <Stack
                direction="row"
                alignItems="center"
                spacing={{ xs: 0.5, sm: 1 }}
                sx={{ justifySelf: "end", flexShrink: 0 }}
              >
                <ActionCenter />
                <ExpiringItemsNotification />
                <LowStockNotification />
                <OverduePaymentsNotification />

                {user && (
                  <Typography
                    variant="subtitle2"
                    fontWeight="bold"
                    noWrap
                    sx={{
                      ml: 0.5,
                      maxWidth: 130,
                      display: { xs: "none", xl: "block" },
                    }}
                  >
                    {user.name}
                  </Typography>
                )}

                <Tooltip title="Account Settings">
                  <IconButton
                    onClick={handleProfileClick}
                    size="small"
                    aria-controls={openMenu ? "account-menu" : undefined}
                    aria-haspopup="true"
                    aria-expanded={openMenu ? "true" : undefined}
                  >
                    <Box
                      sx={{
                        width: 32,
                        height: 32,
                        bgcolor: muiTheme.palette.primary.main,
                        color: muiTheme.palette.primary.contrastText,
                        borderRadius: "50%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <User size={17} />
                    </Box>
                  </IconButton>
                </Tooltip>
              </Stack>
            </Toolbar>

            <Menu
              anchorEl={anchorEl}
              id="account-menu"
              open={openMenu}
              onClose={handleProfileClose}
              onClick={handleProfileClose}
              PaperProps={{
                elevation: 0,
                sx: {
                  overflow: "visible",
                  filter: "drop-shadow(0px 2px 8px rgba(0,0,0,0.32))",
                  mt: 1.5,
                  minWidth: 150,
                  "& .MuiAvatar-root": {
                    width: 32,
                    height: 32,
                    ml: -0.5,
                    mr: 1,
                  },
                  "&:before": {
                    content: '""',
                    display: "block",
                    position: "absolute",
                    top: 0,
                    right: 14,
                    width: 10,
                    height: 10,
                    bgcolor: "background.paper",
                    transform: "translateY(-50%) rotate(45deg)",
                    zIndex: 0,
                  },
                },
              }}
              transformOrigin={{ horizontal: "right", vertical: "top" }}
              anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
            >
              <MenuItem onClick={handleSettingsClick}>
                <ListItemIcon>
                  <Settings size={18} />
                </ListItemIcon>
                Settings
              </MenuItem>
              <MenuItem onClick={handleLogout} sx={{ color: "error.main" }}>
                <ListItemIcon>
                  <LogOut size={18} color={muiTheme.palette.error.main} />
                </ListItemIcon>
                Logout
              </MenuItem>
            </Menu>
          </AppBar>
        )}

        {/* Focus Mode Exit Button - VISIBLE ONLY IN FOCUS MODE */}
        {isFocusMode && (
          <Box
            sx={{
              position: "absolute",
              top: 16,
              left: 16,
              zIndex: 1200,
            }}
          >
            <Tooltip
              title={
                isFocusLocked
                  ? "Focus Locked (Ctrl+Alt+F)"
                  : "Exit Focus Mode (Esc)"
              }
            >
              <IconButton
                onClick={handleFocusExitClick}
                sx={{
                  bgcolor: muiTheme.palette.background.paper,
                  boxShadow: 3,
                  border: `1px solid ${muiTheme.palette.divider}`,
                  "&:hover": {
                    bgcolor: muiTheme.palette.action.hover,
                    transform: "scale(1.05)",
                  },
                  transition: "all 0.2s",
                }}
              >
                {isFocusLocked ? (
                  <Lock size={20} color={muiTheme.palette.error.main} />
                ) : (
                  <ArrowLeft size={20} color={muiTheme.palette.text.primary} />
                )}
              </IconButton>
            </Tooltip>
          </Box>
        )}

        {/* Scrollable Page Content Area */}
        <Box
          component="main"
          sx={{
            flexGrow: 1,
            minWidth: 0,
            width: "100%",
            overflowY: "auto",
            overflowX: "hidden",
            p: 0,
            bgcolor: muiTheme.palette.background.paper,
          }}
        >
          {children}
        </Box>
      </Box>

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onReplayTutorial={() => {
          try {
            localStorage.removeItem(NAV_TUTORIAL_KEY);
          } catch {}
          setShowNavTutorial(true);
        }}
      />

      {/* Check Print Modal */}
      <CheckPrintModal
        open={checkPrintOpen}
        onClose={() => setCheckPrintOpen(false)}
      />

      {/* Gateway of KOSH Quick Jump Modal (Alt+G) */}
      <GatewayModal open={gatewayOpen} onClose={() => setGatewayOpen(false)} />

      {/* One-Time Top-Bar Navigation Tutorial Callout */}
      {showNavTutorial && !isFocusMode && (
        <Box
          sx={{
            position: "fixed",
            top: 10,
            left: 12,
            zIndex: muiTheme.zIndex.modal + 1,
            width: 340,
            bgcolor: muiTheme.palette.background.paper,
            border: `1.5px solid ${muiTheme.palette.primary.main}`,
            borderRadius: 3,
            boxShadow: "0 14px 36px rgba(17, 24, 39, 0.18)",
            p: 2,
          }}
        >
          {/* Upward Pointer Arrow toward KOSH & Menu button */}
          <Box
            sx={{
              position: "absolute",
              top: -7,
              left: 62,
              width: 12,
              height: 12,
              bgcolor: muiTheme.palette.background.paper,
              borderLeft: `1.5px solid ${muiTheme.palette.primary.main}`,
              borderTop: `1.5px solid ${muiTheme.palette.primary.main}`,
              transform: "rotate(45deg)",
            }}
          />
          <Stack spacing={1.25}>
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="center"
            >
              <Typography
                variant="subtitle2"
                fontWeight={800}
                color="primary.main"
              >
                New Clean Navigation
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  px: 0.75,
                  py: 0.15,
                  borderRadius: 1,
                  bgcolor: alpha(muiTheme.palette.primary.main, 0.1),
                  color: "primary.main",
                  fontWeight: 700,
                }}
              >
                Tip
              </Typography>
            </Stack>

            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ lineHeight: 1.5 }}
            >
              The sidebar is now tucked into the top bar so your tables, POS,
              and dashboards get <strong>100% full width</strong>:
            </Typography>

            <Stack spacing={0.75} sx={{ pl: 0.5 }}>
              <Typography variant="caption" color="text.primary">
                • Click <strong>KOSH</strong> at the top-left to jump to{" "}
                <strong>Gateway of KOSH</strong>.
              </Typography>
              <Typography variant="caption" color="text.primary">
                • Click <strong>☰ Menu</strong> (or press{" "}
                <strong>Ctrl+B</strong>) for the full multi-column menu &amp;{" "}
                <strong>+Tab</strong> shortcuts.
              </Typography>
              <Typography variant="caption" color="text.primary">
                • Press <strong>Alt+G</strong> anytime for the Tally-style{" "}
                <strong>Quick Gateway Menu</strong> (keyboard-first jump with
                single-key hotkeys).
              </Typography>
            </Stack>

            <Stack
              direction="row"
              spacing={1}
              justifyContent="flex-end"
              pt={0.5}
            >
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  dismissNavTutorial();
                  setGatewayOpen(true);
                }}
                sx={{
                  borderRadius: "8px",
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                Try Alt+G
              </Button>
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  dismissNavTutorial();
                  setMobileOpen(true);
                }}
                sx={{
                  borderRadius: "8px",
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                Open Menu
              </Button>
              <Button
                size="small"
                variant="contained"
                onClick={dismissNavTutorial}
                sx={{
                  borderRadius: "8px",
                  textTransform: "none",
                  fontWeight: 700,
                }}
              >
                Got it
              </Button>
            </Stack>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
