export type Theme = "light" | "dark";
const themeKey = "buildtrail:theme";

/** Appearance is a non-sensitive device preference, independent of account saves. */
export function readTheme(): Theme {
  try {
    return localStorage.getItem(themeKey) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
}
export function saveTheme(theme: Theme): void {
  applyTheme(theme);
  try {
    localStorage.setItem(themeKey, theme);
  } catch {
    // Private browsing/storage policies must not prevent an in-session choice.
  }
}
