import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode
} from "react";
import {
  getStoredSession,
  completeOAuthLoginRequest,
  loginRequest,
  logoutRequest,
  otpLoginRequest,
  requestOtpCode,
  restoreSession,
  signupRequest,
  type LoginPayload,
  type SignupPayload
} from "../lib/auth";
import { DB_CHANGE_EVENT, STORAGE_KEYS } from "../lib/db";
import type { AuthSession } from "../types";

interface AuthContextValue {
  user: AuthSession | null;
  login: (payload: LoginPayload) => Promise<AuthSession>;
  requestOtp: (identifier: string) => Promise<void>;
  loginWithOtp: (identifier: string, code: string) => Promise<AuthSession>;
  signup: (payload: SignupPayload) => Promise<AuthSession>;
  completeOAuthLogin: (accessToken: string) => Promise<AuthSession>;
  logout: () => void;
  refreshSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthSession | null>(() => getStoredSession());

  const refreshSession = useCallback(() => {
    setUser(getStoredSession());
  }, []);

  useEffect(() => {
    let active = true;
    restoreSession().then((session) => {
      if (active) {
        setUser(session);
      }
    });

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === STORAGE_KEYS.SESSION ||
        e.key === STORAGE_KEYS.USERS ||
        e.key === STORAGE_KEYS.SEEDED ||
        e.key === null
      ) {
        setUser(getStoredSession());
      }
    };

    const handleLocalDb = (e: Event) => {
      const detail = (e as CustomEvent<{ key?: string }>).detail;
      if (
        detail?.key === STORAGE_KEYS.SESSION ||
        detail?.key === STORAGE_KEYS.USERS ||
        detail?.key === STORAGE_KEYS.SEEDED
      ) {
        setUser(getStoredSession());
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(DB_CHANGE_EVENT, handleLocalDb);
    return () => {
      active = false;
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(DB_CHANGE_EVENT, handleLocalDb);
    };
  }, []);

  const login = useCallback(async (payload: LoginPayload) => {
    const session = await loginRequest(payload);
    setUser(session);
    return session;
  }, []);

  const requestOtp = useCallback(async (identifier: string) => {
    await requestOtpCode(identifier);
  }, []);

  const loginWithOtp = useCallback(async (identifier: string, code: string) => {
    const session = await otpLoginRequest(identifier, code);
    setUser(session);
    return session;
  }, []);

  const signup = useCallback(async (payload: SignupPayload) => {
    const session = await signupRequest(payload);
    setUser(session);
    return session;
  }, []);

  const completeOAuthLogin = useCallback(async (accessToken: string) => {
    const session = await completeOAuthLoginRequest(accessToken);
    setUser(session);
    return session;
  }, []);

  const logout = useCallback(() => {
    logoutRequest();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        requestOtp,
        loginWithOtp,
        signup,
        completeOAuthLogin,
        logout,
        refreshSession
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
