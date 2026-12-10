import { ToggleButton } from "@heroui/react";
import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const storageKey = "signet-theme";
const darkQuery = "(prefers-color-scheme: dark)";

function readPreference(): Theme | null {
  try {
    const value = window.localStorage.getItem(storageKey);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

function subscribeToSystemTheme(onChange: () => void) {
  const media = window.matchMedia(darkQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function readSystemTheme(): Theme {
  return window.matchMedia(darkQuery).matches ? "dark" : "light";
}

export function ThemeToggle() {
  const [preference, setPreference] = useState(readPreference);
  const systemTheme = useSyncExternalStore(subscribeToSystemTheme, readSystemTheme, () => "light");
  const theme = preference ?? systemTheme;
  const Icon = theme === "dark" ? Moon : Sun;

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  function changeTheme(isDark: boolean) {
    const nextTheme = isDark ? "dark" : "light";
    setPreference(nextTheme);
    try {
      window.localStorage.setItem(storageKey, nextTheme);
    } catch {
      // Keep the choice for this visit when storage is unavailable.
    }
  }

  return (
    <ToggleButton className="theme-toggle" variant="ghost" size="sm" isIconOnly
      aria-label="Dark mode" isSelected={theme === "dark"} onChange={changeTheme}>
      <Icon size={16} aria-hidden="true" />
    </ToggleButton>
  );
}
