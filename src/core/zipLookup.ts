import type { ZipEntry } from "./zipdata";

const cache = new Map<string, Record<string, ZipEntry[]> | null>();

/** アプリに同梱した郵便番号データ（public/zipdata/NNN.json）から住所を引く。データが無ければ null。 */
export async function lookupZip(zip: string): Promise<string[] | null> {
  if (!/^\d{7}$/.test(zip)) return [];
  const key = zip.slice(0, 3);
  if (!cache.has(key)) {
    try {
      const res = await fetch(`/zipdata/${key}.json`);
      cache.set(key, res.ok ? await res.json() : res.status === 404 ? {} : null);
    } catch {
      cache.set(key, null);
    }
  }
  const chunk = cache.get(key);
  if (chunk === null) return null;
  return (chunk?.[zip] ?? []).map(([p, c, t]) => p + c + t);
}

export async function zipDataAvailable(): Promise<boolean> {
  try { return (await fetch("/zipdata/index.json")).ok; } catch { return false; }
}
