import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useSession } from "./CloudSession";
import { settings } from "./lib/settings";
import { Settings2 } from "lucide-react";
import { toast } from "sonner";

export type Currency = "USD" | "GHS";
type Theme = "light" | "dark" | "system";
type Preferences = { theme: Theme; currency: Currency; exchangeRate: number };
const KEY = "finance-tools-preferences";
const validRate = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0.000001 && value <= 1000000;
const DEFAULTS: Preferences = { theme: "dark", currency: "USD", exchangeRate: 15 };
function readPreferences(): Preferences {
  try {
    const value = JSON.parse(settings.getItem(KEY) ?? "null");
    return {
      theme: ["light", "dark", "system"].includes(value?.theme) ? value.theme : DEFAULTS.theme,
      currency: value?.currency === "GHS" ? "GHS" : "USD",
      exchangeRate: validRate(value?.exchangeRate) ? value.exchangeRate : DEFAULTS.exchangeRate,
    };
  } catch { return DEFAULTS; }
}
const Context = createContext({ ...DEFAULTS, resolvedTheme: "dark" as "light" | "dark", update: (_: Partial<Preferences>) => {} });
export const usePreferences = () => useContext(Context);
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { revision, user } = useSession();
  const [prefs, setPrefs] = useState(readPreferences);
  const [systemDark, setSystemDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useLayoutEffect(() => { setPrefs(readPreferences()); }, [revision, user?.uid]);
  useEffect(() => {
    const query = matchMedia("(prefers-color-scheme: dark)");
    const changed = () => setSystemDark(query.matches);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  }, []);
  const resolvedTheme = prefs.theme === "system" ? (systemDark ? "dark" : "light") : prefs.theme;
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
    document.documentElement.style.colorScheme = resolvedTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", resolvedTheme === "dark" ? "#070710" : "#f4f6f8");
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", resolvedTheme);
  }, [resolvedTheme]);
  const update = (patch: Partial<Preferences>) => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    try { settings.setItem(KEY, JSON.stringify(next)); } catch { /* storage feedback handled by settings */ }
  };
  return <Context.Provider value={{ ...prefs, resolvedTheme, update }}>{children}</Context.Provider>;
}
export function money(n: number, currency: Currency, compact = true) {
  const abs = Math.abs(n);
  const symbol = currency === "GHS" ? "₵" : "$";
  const sign = n < 0 ? "-" : "";
  const value = compact && abs >= 1e6 ? (abs / 1e6).toFixed(2) + "M" : compact && abs >= 1000 ? (abs / 1000).toFixed(2) + "K" : abs.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + symbol + value;
}
export function useMoney() {
  const { currency, exchangeRate } = usePreferences();
  const factor = currency === "GHS" ? exchangeRate : 1;
  return {
    currency, exchangeRate,
    fmt: (n: number) => money(n * factor, currency),
    fmtFull: (n: number) => money(n * factor, currency, false),
    other: (n: number, compact = true) => currency === "GHS" ? money(n, "USD", compact) : money(n * exchangeRate, "GHS", compact),
    input: (n: number | "") => n === "" ? "" : Number((n * factor).toFixed(8)),
    parse: (s: string) => s === "" ? "" as const : Number(s) / factor,
  };
}
export function PreferenceControls() {
  const { theme, currency, exchangeRate, update } = usePreferences();
  const [rate, setRate] = useState(String(exchangeRate));
  useEffect(() => { setRate(String(exchangeRate)); }, [exchangeRate]);
  const valid = rate.trim() !== "" && validRate(Number(rate));
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (e: PointerEvent) => {
      if (panel.current?.open && !panel.current.contains(e.target as Node)) panel.current.open = false;
    };
    const closeEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && panel.current?.open) {
        panel.current.open = false;
        panel.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeEscape); };
  }, []);
  return <details ref={panel} className="preferences">
    <summary aria-label="App settings"><Settings2 size={17} aria-hidden="true" /><span>Settings</span></summary>
    <div className="preferences-panel">
      <label>Appearance<select aria-label="Theme" value={theme} onChange={e => update({theme: e.target.value as Theme})}>
        <option value="dark">Dark</option><option value="light">Light</option><option value="system">System</option>
      </select></label>
      <label>Currency<select aria-label="Preferred currency" value={currency} onChange={e => update({currency: e.target.value as Currency})}>
        <option value="USD">USD ($)</option><option value="GHS">GHS (₵)</option>
      </select></label>
      <form onSubmit={e => { e.preventDefault(); if (valid) { update({exchangeRate: Number(rate)}); toast.success("Exchange rate applied"); } }}>
        <label>USD → GHS assumption<input aria-label="Exchange rate" type="number" min="0.000001" max="1000000" step="any" value={rate} onChange={e => setRate(e.target.value)} required /></label>
        <small>1 USD = {exchangeRate} GHS. Manual rate, not a live quote.</small>
        <button type="submit" disabled={!valid || Number(rate) === exchangeRate}>Apply rate</button>
      </form>
    </div>
  </details>;
}
