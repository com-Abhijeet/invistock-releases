import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  ReactNode,
} from "react";
import { Box, Typography } from "@mui/material";
import { setApiBaseUrl } from "../lib/api/api";
import KoshSpinningLoader from "../components/KoshSpinningLoader";
import { User } from "../lib/types/UserTypes";
import userApiService from "../lib/api/userService";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

type AppStatus =
  | "loading"
  | "server"
  | "client-connecting"
  | "client-connected";

interface AuthContextType {
  user: User | null;
  appStatus: AppStatus;
  loading: boolean;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  checkPermission: (permission: string) => boolean;
}

const AUTH_USER_SESSION_KEY = "kosh_auth_user";

function getSessionStoredUser(): User | null {
  try {
    localStorage.removeItem("authToken");
    localStorage.removeItem(AUTH_USER_SESSION_KEY);

    const rawUser = sessionStorage.getItem(AUTH_USER_SESSION_KEY);
    if (rawUser) {
      return JSON.parse(rawUser) as User;
    }
  } catch (e) {
    console.warn("Failed to parse session auth user:", e);
  }
  return null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [appStatus, setAppStatus] = useState<AppStatus>("loading");
  const [user, setUser] = useState<User | null>(() => getSessionStoredUser());
  const [authLoading, setAuthLoading] = useState(false);
  const navigate = useNavigate();

  // Keep refs so callbacks stay 100% stable across route changes (useNavigate changes on every route!)
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;
  const userRef = useRef(user);
  userRef.current = user;
  const appStatusRef = useRef(appStatus);
  appStatusRef.current = appStatus;

  // --- Inactivity Timer (15 minutes) ---
  const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
  const logoutTimerRef = useRef<NodeJS.Timeout | null>(null);

  const logout = useCallback(async () => {
    const currentUser = userRef.current;
    if (currentUser) {
      try {
        const machineType =
          appStatusRef.current === "server" ? "server" : "client";
        await userApiService.logout(currentUser.id, machineType);
      } catch (error) {
        console.error("Logout log failed", error);
      }
    }
    sessionStorage.removeItem("authToken");
    sessionStorage.removeItem(AUTH_USER_SESSION_KEY);
    localStorage.removeItem("authToken");
    localStorage.removeItem(AUTH_USER_SESSION_KEY);

    const electronApi = (window as any).electron;
    if (electronApi?.setAuthSession) {
      electronApi.setAuthSession(null);
    }

    setUser(null);
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    navigateRef.current("/");
  }, []);

  const resetInactivityTimer = useCallback(() => {
    if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    if (userRef.current) {
      logoutTimerRef.current = setTimeout(() => {
        toast.error("Session expired due to inactivity");
        logout();
      }, INACTIVITY_LIMIT_MS);
    }
  }, [logout, INACTIVITY_LIMIT_MS]);

  // --- Hydrate & Sync In-Memory Session Across Electron Tabs (Runs ONCE on mount) ---
  useEffect(() => {
    const electronApi = (window as any).electron;

    const applyIncomingSession = (
      sessionData: { user?: User; token?: string } | null,
    ) => {
      if (sessionData && sessionData.user) {
        if (sessionData.token) {
          sessionStorage.setItem("authToken", sessionData.token);
        }
        sessionStorage.setItem(
          AUTH_USER_SESSION_KEY,
          JSON.stringify(sessionData.user),
        );
        setUser((prev) => {
          if (
            prev &&
            prev.id === sessionData.user!.id &&
            prev.username === sessionData.user!.username &&
            prev.role === sessionData.user!.role
          ) {
            return prev; // Avoid unnecessary re-renders if user is already identical
          }
          return sessionData.user!;
        });
      } else {
        sessionStorage.removeItem("authToken");
        sessionStorage.removeItem(AUTH_USER_SESSION_KEY);
        setUser((prev) => (prev === null ? null : null));
      }
    };

    if (electronApi?.getAuthSession) {
      electronApi
        .getAuthSession()
        .then((sessionData: any) => {
          if (sessionData && sessionData.user) {
            applyIncomingSession(sessionData);
          }
        })
        .catch(() => {});
    }

    const offSession = electronApi?.onAuthSessionUpdated
      ? electronApi.onAuthSessionUpdated(applyIncomingSession)
      : undefined;

    return () => {
      if (typeof offSession === "function") offSession();
    };
  }, []);

  // --- Electron IPC Init ---
  useEffect(() => {
    let offMode: (() => void) | undefined;
    let offUrl: (() => void) | undefined;

    (async () => {
      try {
        const mode = window.electron?.getAppMode
          ? await window.electron.getAppMode()
          : undefined;
        if (mode === "server") setAppStatus("server");
        else setAppStatus("client-connecting");

        const url = window.electron?.getServerUrl
          ? await window.electron.getServerUrl()
          : undefined;
        if (url) {
          setApiBaseUrl(url);
          setAppStatus("client-connected");
        }
      } catch (e) {
        setAppStatus("client-connecting");
      }
    })();

    if (window.electron?.onSetAppMode) {
      offMode = (window.electron.onSetAppMode as any)(
        (mode: "server" | "client") => {
          setAppStatus(
            mode === "server"
              ? "server"
              : (prev) =>
                  prev === "client-connected" ? prev : "client-connecting",
          );
        },
      );
    }
    if (window.electron?.onSetServerUrl) {
      offUrl = (window.electron.onSetServerUrl as any)((url: string) => {
        setApiBaseUrl(url);
        setAppStatus("client-connected");
      });
    }

    return () => {
      offMode?.();
      offUrl?.();
    };
  }, []);

  // --- Activity Listener (Passive & Lightweight) ---
  useEffect(() => {
    if (!user) return;
    const events = ["keydown", "click"];
    const handleActivity = () => {
      resetInactivityTimer();
    };
    events.forEach((event) =>
      window.addEventListener(event, handleActivity, { passive: true }),
    );
    resetInactivityTimer();

    return () => {
      events.forEach((event) =>
        window.removeEventListener(event, handleActivity),
      );
      if (logoutTimerRef.current) clearTimeout(logoutTimerRef.current);
    };
  }, [user, resetInactivityTimer]);

  // --- Login ---
  const login = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setAuthLoading(true);
      try {
        const machineType =
          appStatusRef.current === "server" ? "server" : "client";
        const response = await userApiService.login({
          username,
          password,
          machineType,
          ip: "127.0.0.1",
        });

        if (response.success && response.user) {
          if (response.token) {
            sessionStorage.setItem("authToken", response.token);
          }
          sessionStorage.setItem(
            AUTH_USER_SESSION_KEY,
            JSON.stringify(response.user),
          );

          const electronApi = (window as any).electron;
          if (electronApi?.setAuthSession) {
            await electronApi.setAuthSession({
              user: response.user,
              token: response.token || "",
            });
          }

          localStorage.setItem("lastUsername", username);
          if (window.electron?.setStoreValue) {
            window.electron.setStoreValue("lastUsername", username);
          }

          setUser(response.user);
          toast.success(`Welcome, ${response.user.name}`);
          return true;
        }
        return false;
      } catch (error: any) {
        console.error("Login failed", error);
        toast.error(error.message || "Login failed");
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    [],
  );

  const checkPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.role === "admin") return true;
      return user.permissions.includes(permission);
    },
    [user],
  );

  const value = useMemo(
    () => ({
      user,
      appStatus,
      loading: authLoading,
      login,
      logout,
      checkPermission,
    }),
    [user, appStatus, authLoading, login, logout, checkPermission],
  );

  if (appStatus === "loading") {
    return (
      <Box
        display="flex"
        justifyContent="center"
        alignItems="center"
        height="100vh"
      >
        <KoshSpinningLoader />
        <Typography sx={{ ml: 2 }}>Initializing System...</Typography>
      </Box>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
