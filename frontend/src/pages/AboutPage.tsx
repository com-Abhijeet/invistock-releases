"use client";

import { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Box,
  Typography,
  Stack,
  Chip,
  LinearProgress,
  Divider,
  Card,
  CardContent,
  CircularProgress,
  Button,
  useTheme,
  Collapse,
  Tooltip,
  alpha,
} from "@mui/material";
import {
  RotateCw,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Mail,
  Phone,
  ShieldCheck,
  Server,
  CreditCard,
  Package,
  Users,
  ChevronRight,
  Database,
  HardDrive,
  Wifi,
  Clock,
  IndianRupee,
  Notebook,
  QrCode,
  Compass,
  Sparkles,
  FileText,
  LayoutDashboard,
  Keyboard,
  HelpCircle,
} from "lucide-react";
import { useUpdate } from "../context/UpdateContext";
import { useNavigate } from "react-router-dom";
import { getLicenseStatus, LicenseStatus } from "../lib/api/LicenseService";
import { getBusinessProfile } from "../lib/api/businessService";
import KbdButton from "../components/ui/Button";
import PatchNotesModal from "../components/PatchNotesModal";
import { menuSections } from "../config/menu";
import rootPackageJson from "../../../package.json";

const EAS_BUILD_URL =
  "https://expo.dev/accounts/com.abhijeet/projects/kosh-mobile/builds/d273b76d-1bd7-4e34-a2d0-ad792914fbce";

const electron =
  typeof window !== "undefined" ? (window as any).electron : undefined;

export default function AboutPage() {
  const theme = useTheme();
  const navigate = useNavigate();

  const {
    status: updateStatus,
    progress,
    currentVersion,
    checkForUpdates,
    restartApp,
  } = useUpdate();

  const [appMode, setAppMode] = useState<string | null>(null);
  const [license, setLicense] = useState<LicenseStatus | null>(null);
  const [patchNotesOpen, setPatchNotesOpen] = useState(false);
  const [showMobileQr, setShowMobileQr] = useState(false);

  // Cloud Sync
  const [syncStatus, setSyncStatus] = useState<boolean>(false);
  const [businessId, setBusinessId] = useState<string>("");
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (electron?.getAppMode) {
      electron
        .getAppMode()
        .then((mode: string) => setAppMode(mode))
        .catch(() => setAppMode("Unknown"));
    }

    getLicenseStatus()
      .then((res) => setLicense(res))
      .catch(() => {});

    getBusinessProfile()
      .then((res) => {
        if (res?.kosh_business_id) {
          setBusinessId(res.kosh_business_id);
        }
      })
      .catch(() => {});

    if (electron?.getCloudSyncStatus) {
      electron.getCloudSyncStatus().then(setSyncStatus);
    }

    if (electron?.onCloudSyncStatus) {
      electron.onCloudSyncStatus((status: boolean) => {
        setSyncStatus(status);
        setReconnecting(false);
      });
    }
  }, []);

  const handleManualReconnect = async () => {
    if (!businessId || !electron?.connectCloudSync) return;
    setReconnecting(true);
    try {
      await electron.connectCloudSync(businessId);
      setTimeout(() => setReconnecting(false), 5000);
    } catch {
      setReconnecting(false);
    }
  };

  const isLicenseWarning =
    license?.status === "expired" || license?.status === "grace_period";

  const displayVersion =
    currentVersion && currentVersion !== "0.0.0"
      ? currentVersion
      : rootPackageJson.version;

  const getGatewayShortcut = (targetPath: string) => {
    for (const section of menuSections) {
      const found = section.items.find((item) => item.path === targetPath);
      if (found && section.hotkey && found.hotkey) {
        return `${section.hotkey} → ${found.hotkey}`;
      }
    }
    return "";
  };

  // Core daily workflows (hotkeys derived directly from menuSections / Alt+G)
  const quickLaunchItems = [
    {
      title: "Sales POS",
      desc: "Fast GST & thermal billing",
      icon: <CreditCard size={19} />,
      path: "/billing",
      accent: theme.palette.primary.main,
      shortcut: getGatewayShortcut("/billing"),
    },
    {
      title: "Sales Register",
      desc: "Invoices, returns & history",
      icon: <Clock size={19} />,
      path: "/sales-history",
      accent: theme.palette.info.main,
      shortcut: getGatewayShortcut("/sales-history"),
    },
    {
      title: "Purchase Voucher",
      desc: "Inward bills, batches & MRP",
      icon: <FileText size={19} />,
      path: "/purchase",
      accent: theme.palette.secondary.main,
      shortcut: getGatewayShortcut("/purchase"),
    },
    {
      title: "Stock Summary",
      desc: "Live stock & valuation",
      icon: <Package size={19} />,
      path: "/inventory",
      accent: theme.palette.success.main,
      shortcut: getGatewayShortcut("/inventory"),
    },
    {
      title: "Payment Register",
      desc: "Cash, UPI & bank receipts",
      icon: <IndianRupee size={19} />,
      path: "/transactions",
      accent: theme.palette.warning.dark,
      shortcut: getGatewayShortcut("/transactions"),
    },
    {
      title: "Customer Register",
      desc: "Party ledgers & balances",
      icon: <Users size={19} />,
      path: "/customers",
      accent: theme.palette.info.dark,
      shortcut: getGatewayShortcut("/customers"),
    },
    {
      title: "Business Dashboard",
      desc: "Sales, margins & cashflow",
      icon: <LayoutDashboard size={19} />,
      path: "/dashboard",
      accent: theme.palette.primary.dark,
      shortcut: getGatewayShortcut("/dashboard"),
    },
    {
      title: "GST Reports",
      desc: "GSTR-1, GSTR-3B & ITC",
      icon: <Notebook size={19} />,
      path: "/gst",
      accent: theme.palette.text.primary,
      shortcut: getGatewayShortcut("/gst"),
    },
  ];

  const handleOpenItem = (e: React.MouseEvent, path: string) => {
    if ((e.ctrlKey || e.metaKey) && electron?.openInNewTab) {
      e.preventDefault();
      electron.openInNewTab(path);
      return;
    }
    navigate(path);
  };

  return (
    <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1320, margin: "0 auto" }}>
      <Stack spacing={2.5}>
        {/* 1. Hero Header */}
        <Card
          elevation={0}
          sx={{
            borderRadius: 3,
            background: `linear-gradient(135deg, ${theme.palette.primary.main} 0%, #24355c 100%)`,
            color: "#ffffff",
            border: `1px solid ${alpha(theme.palette.primary.main, 0.25)}`,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, md: 3.25 } }}>
            <Stack
              direction={{ xs: "column", md: "row" }}
              alignItems={{ xs: "flex-start", md: "center" }}
              justifyContent="space-between"
              spacing={2.5}
            >
              <Stack direction="row" spacing={2.25} alignItems="center">
                <Box
                  component="img"
                  src="./icon.png"
                  alt="KOSH Logo"
                  sx={{
                    width: 60,
                    height: 60,
                    objectFit: "contain",
                    bgcolor: "#ffffff",
                    borderRadius: 2.5,
                    p: 0.75,
                    flexShrink: 0,
                    boxShadow: "0 4px 14px rgba(0,0,0,0.18)",
                  }}
                />
                <Box>
                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap">
                    <Typography
                      variant="h5"
                      fontWeight={900}
                      sx={{ letterSpacing: "0.4px", color: "#ffffff" }}
                    >
                      KOSH
                    </Typography>
                    <Chip
                      label={`v${displayVersion}`}
                      size="small"
                      sx={{
                        height: 22,
                        fontWeight: 700,
                        fontSize: "0.72rem",
                        bgcolor: "rgba(255,255,255,0.14)",
                        color: "#ffffff",
                      }}
                    />
                    {appMode && (
                      <Chip
                        icon={<Server size={13} color="#ffffff" />}
                        label={appMode}
                        size="small"
                        sx={{
                          height: 22,
                          fontWeight: 700,
                          fontSize: "0.72rem",
                          textTransform: "capitalize",
                          bgcolor: "rgba(255,255,255,0.14)",
                          color: "#ffffff",
                        }}
                      />
                    )}
                  </Stack>
                  <Typography
                    variant="body2"
                    sx={{
                      color: "rgba(255,255,255,0.85)",
                      mt: 0.5,
                      maxWidth: 640,
                      lineHeight: 1.5,
                    }}
                  >
                    Business intelligence at counter speed — local-first GST billing, batch &amp;
                    variant inventory, and real-time ledgers that stay privately on your machine.
                  </Typography>
                </Box>
              </Stack>

              <Stack direction="row" spacing={1.25} flexWrap="wrap" sx={{ flexShrink: 0 }}>
                <Button
                  variant="outlined"
                  startIcon={<Compass size={17} />}
                  onClick={() => window.dispatchEvent(new CustomEvent("open-gateway"))}
                  sx={{
                    borderRadius: "10px",
                    textTransform: "none",
                    fontWeight: 700,
                    color: "#ffffff",
                    borderColor: "rgba(255,255,255,0.35)",
                    bgcolor: "rgba(255,255,255,0.08)",
                    "&:hover": {
                      borderColor: "#ffffff",
                      bgcolor: "rgba(255,255,255,0.16)",
                    },
                  }}
                >
                  Quick Jump (Alt+G)
                </Button>
                <Button
                  variant="contained"
                  startIcon={<CreditCard size={17} />}
                  onClick={() => navigate("/billing")}
                  sx={{
                    borderRadius: "10px",
                    textTransform: "none",
                    fontWeight: 800,
                    bgcolor: theme.palette.secondary.main,
                    color: theme.palette.primary.main,
                    boxShadow: "none",
                    "&:hover": {
                      bgcolor: theme.palette.secondary.light,
                      boxShadow: "none",
                    },
                  }}
                >
                  Open Sales POS
                </Button>
              </Stack>
            </Stack>
          </CardContent>
        </Card>

        {/* 2. Main Content Grid (CSS Grid for flush alignment with Hero Banner) */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "minmax(0, 2fr) minmax(0, 1fr)" },
            gap: 2.5,
            alignItems: "start",
          }}
        >
          {/* Left Column: Quick Launch + Shortcuts Guide */}
          <Box sx={{ minWidth: 0 }}>
            <Stack spacing={2.5}>
              {/* Core Workflows */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Stack
                    direction="row"
                    alignItems="center"
                    justifyContent="space-between"
                    mb={2}
                  >
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Zap size={18} color={theme.palette.primary.main} />
                      <Typography variant="subtitle1" fontWeight={800}>
                        Quick Launch
                      </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      Click to open • Ctrl+Click for new tab
                    </Typography>
                  </Stack>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: {
                        xs: "1fr",
                        sm: "repeat(2, 1fr)",
                        lg: "repeat(4, 1fr)",
                      },
                      gap: 1.5,
                    }}
                  >
                    {quickLaunchItems.map((item) => (
                      <Box
                        key={item.title}
                        onClick={(e) => handleOpenItem(e, item.path)}
                        sx={{
                          p: 1.75,
                          borderRadius: 2.5,
                          border: `1px solid ${theme.palette.divider}`,
                          bgcolor: theme.palette.background.paper,
                          cursor: "pointer",
                          position: "relative",
                          transition: "all 0.16s ease",
                          "&:hover": {
                            borderColor: item.accent,
                            bgcolor: alpha(item.accent, 0.03),
                            transform: "translateY(-1px)",
                            "& .ql-new-tab": { opacity: 1 },
                          },
                        }}
                      >
                        <Stack
                          direction="row"
                          justifyContent="space-between"
                          alignItems="center"
                          mb={1.25}
                        >
                          <Box
                            sx={{
                              width: 34,
                              height: 34,
                              borderRadius: 2,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              bgcolor: alpha(item.accent, 0.1),
                              color: item.accent,
                            }}
                          >
                            {item.icon}
                          </Box>

                          <Stack direction="row" spacing={0.5} alignItems="center">
                            {electron?.openInNewTab && (
                              <Tooltip title="Open in New Tab">
                                <Box
                                  component="span"
                                  className="ql-new-tab"
                                  onClick={(e: React.MouseEvent) => {
                                    e.stopPropagation();
                                    electron.openInNewTab(item.path);
                                  }}
                                  sx={{
                                    opacity: 0,
                                    px: 0.6,
                                    py: 0.15,
                                    borderRadius: 1,
                                    fontSize: "0.65rem",
                                    fontWeight: 800,
                                    bgcolor: alpha(theme.palette.primary.main, 0.1),
                                    color: theme.palette.primary.main,
                                    transition: "opacity 0.14s ease",
                                  }}
                                >
                                  +Tab
                                </Box>
                              </Tooltip>
                            )}
                            <Chip
                              label={item.shortcut}
                              size="small"
                              sx={{
                                height: 20,
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                bgcolor: alpha(theme.palette.text.primary, 0.06),
                              }}
                            />
                          </Stack>
                        </Stack>

                        <Typography variant="subtitle2" fontWeight={700} color="text.primary">
                          {item.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.25 }}>
                          {item.desc}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </CardContent>
              </Card>

              {/* How KOSH Works / Keyboard-First Guide */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" alignItems="center" spacing={1} mb={1.75}>
                    <Keyboard size={18} color={theme.palette.primary.main} />
                    <Typography variant="subtitle1" fontWeight={800}>
                      Navigating KOSH Faster
                    </Typography>
                  </Stack>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
                      gap: 1.5,
                    }}
                  >
                    <Box
                      onClick={() => window.dispatchEvent(new CustomEvent("open-gateway"))}
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        bgcolor: alpha(theme.palette.primary.main, 0.03),
                        border: `1px solid ${theme.palette.divider}`,
                        cursor: "pointer",
                        "&:hover": { borderColor: theme.palette.primary.main },
                      }}
                    >
                      <Typography variant="caption" fontWeight={800} color="primary.main">
                        ALT + G or G
                      </Typography>
                      <Typography variant="subtitle2" fontWeight={700} mt={0.25}>
                        Tally Quick Jump
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Jump to any module using two-key hotkeys like S → V or I → M.
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        bgcolor: alpha(theme.palette.info.main, 0.03),
                        border: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Typography variant="caption" fontWeight={800} color="info.main">
                        ☰ MENU / CTRL + B
                      </Typography>
                      <Typography variant="subtitle2" fontWeight={700} mt={0.25}>
                        Full Multi-Column Menu
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        View all modules at once from the top bar without losing screen width.
                      </Typography>
                    </Box>

                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        bgcolor: alpha(theme.palette.success.main, 0.03),
                        border: `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <Typography variant="caption" fontWeight={800} color="success.main">
                        CTRL + T / CTRL + K
                      </Typography>
                      <Typography variant="subtitle2" fontWeight={700} mt={0.25}>
                        Multi-Tab &amp; Search
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Keep POS, Purchases &amp; Dashboards open in separate tabs simultaneously.
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>

              {/* Support Strip */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                }}
              >
                <CardContent
                  sx={{
                    p: 2.25,
                    "&:last-child": { pb: 2.25 },
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 2,
                  }}
                >
                  <Stack direction="row" spacing={1.5} alignItems="center">
                    <Box
                      sx={{
                        width: 36,
                        height: 36,
                        borderRadius: 2,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        bgcolor: alpha(theme.palette.primary.main, 0.08),
                        color: theme.palette.primary.main,
                      }}
                    >
                      <HelpCircle size={20} />
                    </Box>
                    <Box>
                      <Typography variant="subtitle2" fontWeight={700}>
                        Need Help? Made for Bharat
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Support Hours: Monday – Saturday, 10:00 AM to 6:00 PM
                      </Typography>
                    </Box>
                  </Stack>

                  <Stack direction="row" spacing={1}>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<Phone size={15} />}
                      href="tel:+918180904072"
                      sx={{
                        borderRadius: "9px",
                        textTransform: "none",
                        fontWeight: 600,
                        color: "text.primary",
                        borderColor: "divider",
                      }}
                    >
                      +91 8180904072
                    </Button>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={<Mail size={15} />}
                      href="mailto:invistock@gmail.com"
                      sx={{
                        borderRadius: "9px",
                        textTransform: "none",
                        fontWeight: 600,
                        color: "text.primary",
                        borderColor: "divider",
                      }}
                    >
                      Email Support
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            </Stack>
          </Box>

          {/* Right Column: License, Updates, System & Sync */}
          <Box sx={{ minWidth: 0 }}>
            <Stack spacing={2.5}>
              {/* License Card */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  bgcolor: isLicenseWarning
                    ? alpha(theme.palette.error.main, 0.04)
                    : theme.palette.background.paper,
                  border: `1px solid ${
                    isLicenseWarning
                      ? theme.palette.error.main
                      : theme.palette.divider
                  }`,
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" spacing={1.75} alignItems="flex-start">
                    <Box
                      sx={{
                        p: 1,
                        borderRadius: 2,
                        bgcolor: alpha(
                          isLicenseWarning
                            ? theme.palette.error.main
                            : theme.palette.success.main,
                          0.1,
                        ),
                        color: isLicenseWarning ? "error.main" : "success.main",
                      }}
                    >
                      {isLicenseWarning ? (
                        <AlertTriangle size={22} />
                      ) : (
                        <ShieldCheck size={22} />
                      )}
                    </Box>
                    <Box flex={1}>
                      <Typography
                        variant="subtitle1"
                        fontWeight={800}
                        color={isLicenseWarning ? "error.main" : "text.primary"}
                      >
                        {isLicenseWarning
                          ? license?.status === "expired"
                            ? "License Expired"
                            : "Grace Period"
                          : "License Active"}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" mt={0.25}>
                        {isLicenseWarning ? "Expired on " : "Valid until "}
                        <strong>
                          {license?.data?.expiryDate
                            ? new Date(license.data.expiryDate).toLocaleDateString("en-IN")
                            : "Lifetime / Unlimited"}
                        </strong>
                      </Typography>

                      <Button
                        variant="text"
                        size="small"
                        onClick={() => navigate("/view-license")}
                        endIcon={<ChevronRight size={15} />}
                        sx={{
                          mt: 1.25,
                          p: 0,
                          textTransform: "none",
                          fontWeight: 700,
                          "&:hover": { bgcolor: "transparent", textDecoration: "underline" },
                        }}
                      >
                        View License Details
                      </Button>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>

              {/* Update Center */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  border: `1px solid ${
                    updateStatus === "available"
                      ? theme.palette.primary.main
                      : theme.palette.divider
                  }`,
                  bgcolor: theme.palette.background.paper,
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                {updateStatus === "downloading" && progress && (
                  <LinearProgress
                    variant="determinate"
                    value={progress.percent}
                    sx={{ position: "absolute", top: 0, left: 0, right: 0, height: 4 }}
                  />
                )}
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                    <Box>
                      <Typography variant="subtitle1" fontWeight={800}>
                        Update Center
                      </Typography>
                      <Stack direction="row" spacing={1} alignItems="center" mt={0.5}>
                        <Typography variant="caption" color="text.secondary">
                          Version: <strong>v{displayVersion}</strong>
                        </Typography>
                        <Button
                          variant="outlined"
                          size="small"
                          startIcon={<Sparkles size={13} />}
                          onClick={() => setPatchNotesOpen(true)}
                          sx={{
                            height: 22,
                            px: 1,
                            fontSize: "0.68rem",
                            fontWeight: 700,
                            textTransform: "none",
                            borderRadius: 1.5,
                          }}
                        >
                          What&apos;s New
                        </Button>
                      </Stack>
                    </Box>
                    <Box
                      sx={{
                        color: updateStatus === "ready" ? "success.main" : "text.secondary",
                      }}
                    >
                      {updateStatus === "checking" ? (
                        <CircularProgress size={20} color="inherit" thickness={4} />
                      ) : updateStatus === "ready" ? (
                        <CheckCircle2 size={22} />
                      ) : (
                        <RotateCw size={20} />
                      )}
                    </Box>
                  </Stack>

                  <Box sx={{ mt: 2 }}>
                    {updateStatus === "idle" || updateStatus === "checking" ? (
                      <KbdButton
                        variant="primary"
                        label={
                          updateStatus === "checking"
                            ? "Checking for updates..."
                            : "Check for Updates"
                        }
                        underlineChar="U"
                        shortcut="ctrl+u"
                        disabled={updateStatus === "checking"}
                        onClick={checkForUpdates}
                        fullWidth
                      />
                    ) : updateStatus === "downloading" && progress ? (
                      <Box>
                        <Stack direction="row" justifyContent="space-between" mb={0.5}>
                          <Typography variant="caption">Downloading Update...</Typography>
                          <Typography variant="caption" color="primary">
                            {Math.round(progress.percent)}%
                          </Typography>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={progress.percent}
                          sx={{ height: 6, borderRadius: 3 }}
                        />
                      </Box>
                    ) : updateStatus === "ready" ? (
                      <KbdButton
                        variant="secondary"
                        color="primary"
                        label="Restart to Install"
                        underlineChar="R"
                        shortcut="ctrl+alt+r"
                        onClick={restartApp}
                        startIcon={<Zap size={18} />}
                        fullWidth
                      />
                    ) : null}
                  </Box>
                </CardContent>
              </Card>

              {/* System, Data Ownership & Cloud Sync */}
              <Card
                elevation={0}
                sx={{
                  borderRadius: 3,
                  border: `1px solid ${theme.palette.divider}`,
                  bgcolor: theme.palette.background.paper,
                }}
              >
                <CardContent sx={{ p: 2.5 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.5}>
                    <Typography variant="subtitle1" fontWeight={800}>
                      System &amp; Sync
                    </Typography>
                    <Chip
                      label="Local-First"
                      size="small"
                      sx={{
                        height: 20,
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        bgcolor: alpha(theme.palette.success.main, 0.1),
                        color: "success.main",
                      }}
                    />
                  </Stack>

                  <Stack divider={<Divider />} spacing={1.25}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" pt={0.5}>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        <Database size={16} color={theme.palette.text.secondary} />
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            Local SQLite Engine
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Private offline storage on this PC
                          </Typography>
                        </Box>
                      </Stack>
                      <Box
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          bgcolor: "success.main",
                        }}
                      />
                    </Stack>

                    <Stack direction="row" justifyContent="space-between" alignItems="center" pt={1}>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        <HardDrive size={16} color={theme.palette.text.secondary} />
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            Data Ownership
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Your business records stay yours
                          </Typography>
                        </Box>
                      </Stack>
                    </Stack>

                    <Stack direction="row" justifyContent="space-between" alignItems="center" pt={1}>
                      <Stack direction="row" spacing={1.25} alignItems="center">
                        <Wifi
                          size={16}
                          color={
                            syncStatus
                              ? theme.palette.success.main
                              : theme.palette.error.main
                          }
                        />
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            Kosh Cloud Sync
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {syncStatus ? "Connected" : "Offline"}
                          </Typography>
                        </Box>
                      </Stack>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <Chip
                          label={syncStatus ? "Online" : "Offline"}
                          color={syncStatus ? "success" : "error"}
                          size="small"
                          variant={syncStatus ? "filled" : "outlined"}
                          sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700 }}
                        />
                        {!syncStatus && businessId && (
                          <Button
                            variant="outlined"
                            size="small"
                            disabled={reconnecting}
                            onClick={handleManualReconnect}
                            sx={{
                              minWidth: 0,
                              px: 1,
                              height: 22,
                              fontSize: "0.7rem",
                              textTransform: "none",
                              borderRadius: 1.5,
                            }}
                          >
                            {reconnecting ? "..." : "Retry"}
                          </Button>
                        )}
                      </Stack>
                    </Stack>

                    {/* Collapsible Mobile Companion QR */}
                    <Box pt={1}>
                      <Button
                        size="small"
                        fullWidth
                        variant="outlined"
                        startIcon={<QrCode size={15} />}
                        onClick={() => setShowMobileQr((prev) => !prev)}
                        sx={{
                          borderRadius: "9px",
                          textTransform: "none",
                          fontWeight: 600,
                          color: "text.primary",
                          borderColor: "divider",
                        }}
                      >
                        {showMobileQr ? "Hide Mobile Companion QR" : "Mobile Companion App QR"}
                      </Button>

                      <Collapse in={showMobileQr}>
                        <Box
                          sx={{
                            mt: 1.5,
                            p: 1.75,
                            borderRadius: 2,
                            bgcolor: alpha(theme.palette.primary.main, 0.03),
                            border: `1px dashed ${theme.palette.divider}`,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 1,
                          }}
                        >
                          <Box
                            sx={{
                              p: 1,
                              bgcolor: "#ffffff",
                              borderRadius: 1.5,
                              border: `1px solid ${theme.palette.divider}`,
                            }}
                          >
                            <QRCodeSVG
                              value={EAS_BUILD_URL}
                              size={128}
                              level="M"
                              includeMargin={false}
                            />
                          </Box>
                          <Typography variant="caption" color="text.secondary" textAlign="center">
                            Scan with Android to install KOSH Mobile testing build.
                          </Typography>
                        </Box>
                      </Collapse>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            </Stack>
          </Box>
        </Box>
      </Stack>

      <PatchNotesModal
        open={patchNotesOpen}
        onClose={() => setPatchNotesOpen(false)}
        currentAppVersion={currentVersion}
      />
    </Box>
  );
}
