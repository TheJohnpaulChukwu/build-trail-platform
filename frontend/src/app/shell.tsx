import {
  PreferencesProvider,
  useReadingPreferences,
} from "../features/settings/preferences.js";
import { AccountControl } from "../features/auth/account-control.js";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { applyTheme, readTheme, saveTheme } from "./appearance.js";
import styles from "./shell.module.css";

export function Shell() {
  return (
    <PreferencesProvider>
      <ShellContent />
    </PreferencesProvider>
  );
}
function ShellContent() {
  const preferences = useReadingPreferences();
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    if (!preferences) applyTheme(theme);
  }, [theme, preferences]);
  useEffect(() => {
    if (preferences)
      setTheme(
        preferences.values.theme === "system"
          ? typeof matchMedia === "function" &&
            matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : preferences.values.theme,
      );
  }, [preferences?.values.theme]);
  return (
    <div className={styles.shell} data-focus={preferences?.values.focus}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <header className={styles.header}>
        <Link className={styles.brand} to="/courses">
          <svg
            aria-hidden="true"
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
          >
            <path
              d="M5 23V5h8a5 5 0 0 1 0 10H5m8 0h4a4 4 0 0 1 0 8H5"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <circle cx="22" cy="5" r="3" fill="currentColor" />
          </svg>
          BuildTrail
        </Link>
        <nav aria-label="Main navigation" className={styles.navigation}>
          <NavLink to="/courses">Courses</NavLink>
          {import.meta.env.DEV && (
            <NavLink to="/design-preview">Design preview</NavLink>
          )}
        </nav>
        <AccountControl />
        <button
          className={styles.theme}
          type="button"
          aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
          disabled={preferences?.disabled}
          onClick={() => {
            const next = theme === "light" ? "dark" : "light";
            preferences?.edit({ theme: next });
            saveTheme(next);
            setTheme(next);
          }}
        >
          <span aria-hidden="true">{theme === "light" ? "◐" : "☀"}</span>
          <span>Theme</span>
        </button>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        <Outlet />
      </main>
      <footer className={styles.footer}>
        <span>BuildTrail</span>
        <span>Learn by building. One concept at a time.</span>
        <Link to="/privacy">Privacy</Link>
      </footer>
    </div>
  );
}
