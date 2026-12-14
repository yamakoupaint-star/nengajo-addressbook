/**
 * 日本郵便「郵便番号データ（UTF-8版 utf_ken_all.csv）」を、郵便番号→住所の辞書にする。
 * 他のファイルを import しない（ビルド用スクリプトから直接読み込むため）。
 * 列: 3=郵便番号7桁, 7=都道府県, 8=市区町村, 9=町域（1始まり）
 */
export type ZipEntry = [pref: string, city: string, town: string];

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "", q = false;
  for (const ch of line) {
    if (ch === '"') q = !q;
    else if (ch === "," && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/** 町域名の定型文やかっこ書きを取り除き、住所入力に使える形にする。 */
export function cleanTown(town: string): string {
  if (town === "以下に掲載がない場合") return "";
  if (/の次に番地がくる場合$/.test(town)) return "";
  if (/[市町村]一円$/.test(town)) return "";
  return town.replace(/（.*）$/, "").replace(/（.*$/, "");
}

export function parseKenAll(text: string): Map<string, ZipEntry[]> {
  const map = new Map<string, ZipEntry[]>();
  let pending: { zip: string; pref: string; city: string; town: string } | null = null;
  const flush = (zip: string, pref: string, city: string, town: string) => {
    const t = cleanTown(town);
    const list = map.get(zip) ?? [];
    if (!list.some((e) => e[0] === pref && e[1] === city && e[2] === t)) list.push([pref, city, t]);
    map.set(zip, list);
  };
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const c = splitCsvLine(raw);
    if (c.length < 9) continue;
    const zip = c[2], pref = c[6], city = c[7], town = c[8];
    // かっこが閉じていない町域は次の行に続く
    if (pending && pending.zip === zip) {
      pending.town += town;
      if (pending.town.includes("）")) { flush(pending.zip, pending.pref, pending.city, pending.town); pending = null; }
      continue;
    }
    if (pending) { flush(pending.zip, pending.pref, pending.city, pending.town); pending = null; }
    if (town.includes("（") && !town.includes("）")) { pending = { zip, pref, city, town }; continue; }
    flush(zip, pref, city, town);
  }
  if (pending) flush(pending.zip, pending.pref, pending.city, pending.town);
  return map;
}

/** 郵便番号の上3桁ごとに分けた JSON にする（アプリは必要な分だけ読む）。 */
export function chunkByPrefix(map: Map<string, ZipEntry[]>): Map<string, Record<string, ZipEntry[]>> {
  const out = new Map<string, Record<string, ZipEntry[]>>();
  for (const [zip, list] of map) {
    const k = zip.slice(0, 3);
    const obj = out.get(k) ?? {};
    obj[zip] = list;
    out.set(k, obj);
  }
  return out;
}
