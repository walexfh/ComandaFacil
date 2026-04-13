import { createContext, useContext, useState, useEffect, useCallback, ReactNode, RefObject } from "react";

type Theme = "dark" | "light";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggleTheme: () => {},
});

interface ThemeProviderProps {
  children: ReactNode;
  storageKey: string;
  defaultTheme?: Theme;
  rootRef?: RefObject<HTMLElement | null>;
}

export function ThemeProvider({ children, storageKey, defaultTheme = "light", rootRef }: ThemeProviderProps) {
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem(storageKey) as Theme) ?? defaultTheme;
    } catch {
      return defaultTheme;
    }
  });

  useEffect(() => {
    const el = rootRef?.current ?? document.documentElement;
    el.classList.remove("dark", "light");
    el.classList.add(theme);
    try {
      localStorage.setItem(storageKey, theme);
    } catch {}
  }, [theme, storageKey, rootRef]);

  const toggleTheme = useCallback(() => setTheme(t => (t === "dark" ? "light" : "dark")), []);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
