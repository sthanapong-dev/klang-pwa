/** "12.500" → "12.5" with the unit's decimal places at most */
export function qty(value: string | number, decimals = 3): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return String(value);
  return n.toLocaleString("th-TH", { maximumFractionDigits: decimals });
}

const LAST_KEY = (k: string) => `klung.pwa.last.${k}`;
export const remember = (key: string, value: string | number | null) => {
  try {
    if (value == null) localStorage.removeItem(LAST_KEY(key));
    else localStorage.setItem(LAST_KEY(key), String(value));
  } catch {
    /* ignore */
  }
};
export const recall = (key: string): string | null => {
  try {
    return localStorage.getItem(LAST_KEY(key));
  } catch {
    return null;
  }
};

export const workspaceRemember = (orgScope: string | number | null | undefined, key: string, value: string | number | null) => {
  if (orgScope == null || orgScope === "") return;
  remember(`ws.${orgScope}.${key}`, value);
};

export const workspaceRecall = (orgScope: string | number | null | undefined, key: string): string | null => {
  if (orgScope == null || orgScope === "") return null;
  return recall(`ws.${orgScope}.${key}`);
};

export function formatVariantOptions(options?: Record<string, string> | null): string {
  if (!options) return "";
  return Object.entries(options)
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}: ${v}`)
    .join(" · ");
}
