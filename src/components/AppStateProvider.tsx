"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { translate, type TranslationKey } from "@/lib/i18n";
import type {
  AccountRole,
  BuddySettings,
  DemoAccount,
  Locale,
  UserRole,
  VerificationStatus,
} from "@/types";

interface AppStateContextValue {
  role: UserRole;
  setRole: (role: UserRole) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey) => string;
  splashReplayKey: number;
  replaySplash: () => void;
  toast: string | null;
  showToast: (message: string) => void;
  account: DemoAccount | null;
  saveAccount: (next: DemoAccount, activeRole?: UserRole) => void;
  updateAccount: (patch: Partial<DemoAccount>) => void;
  updateVerificationStatus: (status: VerificationStatus) => void;
  signInDemo: (contact: { email?: string; phone?: string }) => DemoAccount;
  signOutDemo: () => void;
  deleteAccount: () => void;
  buddySettings: BuddySettings;
  updateBuddySettings: (patch: Partial<BuddySettings>) => void;
  customCursorEnabled: boolean;
  setCustomCursorEnabled: (enabled: boolean) => void;
  isSensitivePage: boolean;
  setIsSensitivePage: (sensitive: boolean) => void;
}

const ROLE_STORAGE_KEY = "solvenation_dev_role";
const LOCALE_STORAGE_KEY = "solvenation_locale";
const ACCOUNT_STORAGE_KEY = "solvenation_demo_account";
const BUDDY_STORAGE_KEY = "solvenation_buddy_settings";
const CURSOR_STORAGE_KEY = "solvenation_custom_cursor";

const DEFAULT_BUDDY_SETTINGS: BuddySettings = {
  physics: true,
  sound: false,
  hidden: false,
};

const VALID_ROLES: UserRole[] = [
  "Visitor",
  "Builder",
  "Funder",
  "Local checker",
];

const VALID_LOCALES: Locale[] = ["en", "hi", "mr"];

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function createSampleAccount(contact?: {
  email?: string;
  phone?: string;
}): DemoAccount {
  return {
    id: "me",
    name: "Aarav Deshpande",
    city: "Pune",
    state: "Maharashtra",
    roles: ["Builder"],
    verificationStatus: "Pending",
    email: contact?.email ?? "aarav.demo@example.com",
    phone: contact?.phone ?? "+91 98200 00000",
    skills: ["Next.js", "TypeScript", "Marathi UI", "WhatsApp bots"],
    pastWorkLink: "https://example.com/aarav-work",
    languages: ["English", "Marathi", "Hindi"],
    workStyle: "Solo",
    fixedCount: 1,
    streakWeeks: 3,
    badges: ["First Fix"],
    notifications: {
      stepUpdates: true,
      cityProblems: true,
      weeklySummary: false,
    },
    joinedAt: new Date().toISOString().slice(0, 10),
  };
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<UserRole>("Visitor");
  const [locale, setLocaleState] = useState<Locale>("en");
  const [splashReplayKey, setSplashReplayKey] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [account, setAccountState] = useState<DemoAccount | null>(null);
  const [buddySettings, setBuddySettings] = useState<BuddySettings>(
    DEFAULT_BUDDY_SETTINGS,
  );
  const [customCursorEnabled, setCustomCursorState] = useState<boolean>(true);
  const [isSensitivePage, setIsSensitivePage] = useState<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const savedRole = window.localStorage.getItem(ROLE_STORAGE_KEY);
      if (savedRole && VALID_ROLES.includes(savedRole as UserRole)) {
        setRoleState(savedRole as UserRole);
      }
      const savedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (savedLocale && VALID_LOCALES.includes(savedLocale as Locale)) {
        setLocaleState(savedLocale as Locale);
      }
      const savedAccount = window.localStorage.getItem(ACCOUNT_STORAGE_KEY);
      if (savedAccount) {
        const parsed = JSON.parse(savedAccount) as DemoAccount;
        if (parsed && parsed.name) {
          setAccountState(parsed);
        }
      }
      const savedBuddy = window.localStorage.getItem(BUDDY_STORAGE_KEY);
      if (savedBuddy) {
        const parsed = JSON.parse(savedBuddy) as Partial<BuddySettings>;
        setBuddySettings({
          physics: parsed.physics ?? true,
          sound: parsed.sound ?? false,
          hidden: parsed.hidden ?? false,
        });
      }
      const savedCursor = window.localStorage.getItem(CURSOR_STORAGE_KEY);
      if (savedCursor === "0" || savedCursor === "false") {
        setCustomCursorState(false);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const persistRole = useCallback((next: UserRole) => {
    setRoleState(next);
    try {
      window.localStorage.setItem(ROLE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const persistAccount = useCallback((next: DemoAccount | null) => {
    setAccountState(next);
    try {
      if (next) {
        window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(next));
      } else {
        window.localStorage.removeItem(ACCOUNT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setRole = useCallback(
    (next: UserRole) => {
      persistRole(next);
    },
    [persistRole],
  );

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey) => translate(locale, key),
    [locale],
  );

  const replaySplash = useCallback(() => {
    setSplashReplayKey((prev) => prev + 1);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3400);
  }, []);

  const saveAccount = useCallback(
    (next: DemoAccount, activeRole?: UserRole) => {
      persistAccount(next);
      const targetRole: UserRole =
        activeRole ?? (next.roles[0] as AccountRole | undefined) ?? "Builder";
      persistRole(targetRole);
    },
    [persistAccount, persistRole],
  );

  const updateAccount = useCallback(
    (patch: Partial<DemoAccount>) => {
      setAccountState((prev) => {
        if (!prev) return prev;
        const merged = { ...prev, ...patch };
        try {
          window.localStorage.setItem(
            ACCOUNT_STORAGE_KEY,
            JSON.stringify(merged),
          );
        } catch {
          // Ignore storage access errors
        }
        return merged;
      });
    },
    [],
  );

  const updateVerificationStatus = useCallback(
    (status: VerificationStatus) => {
      updateAccount({ verificationStatus: status });
    },
    [updateAccount],
  );

  const signInDemo = useCallback(
    (contact: { email?: string; phone?: string }) => {
      const next = account
        ? {
            ...account,
            email: contact.email ?? account.email,
            phone: contact.phone ?? account.phone,
          }
        : createSampleAccount(contact);
      persistAccount(next);
      persistRole(next.roles[0] ?? "Builder");
      return next;
    },
    [account, persistAccount, persistRole],
  );

  const signOutDemo = useCallback(() => {
    persistRole("Visitor");
    showToast("Signed out of demo session.");
  }, [persistRole, showToast]);

  const deleteAccount = useCallback(() => {
    persistAccount(null);
    persistRole("Visitor");
    showToast("Demo account deleted.");
  }, [persistAccount, persistRole, showToast]);

  const updateBuddySettings = useCallback((patch: Partial<BuddySettings>) => {
    setBuddySettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(BUDDY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const setCustomCursorEnabled = useCallback((enabled: boolean) => {
    setCustomCursorState(enabled);
    try {
      window.localStorage.setItem(CURSOR_STORAGE_KEY, enabled ? "1" : "0");
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  return (
    <AppStateContext.Provider
      value={{
        role,
        setRole,
        locale,
        setLocale,
        t,
        splashReplayKey,
        replaySplash,
        toast,
        showToast,
        account,
        saveAccount,
        updateAccount,
        updateVerificationStatus,
        signInDemo,
        signOutDemo,
        deleteAccount,
        buddySettings,
        updateBuddySettings,
        customCursorEnabled,
        setCustomCursorEnabled,
        isSensitivePage,
        setIsSensitivePage,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return ctx;
}
