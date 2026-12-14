/** カタカナをひらがなに変換する（ヴ等も含む）。 */
export function kataToHira(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** 全角英数を半角に変換する。 */
export function toHalfWidthAlnum(s: string): string {
  return s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

/** 半角・全角どちらのスペースでも最初の区切りで姓と名に分ける。 */
export function splitName(full: string): { last: string; first: string } {
  const t = full.trim().replace(/[\s　]+/g, " ");
  const i = t.indexOf(" ");
  if (i < 0) return { last: t, first: "" };
  return { last: t.slice(0, i), first: t.slice(i + 1).replace(/ /g, "") };
}

/** 郵便番号を7桁の数字だけにする。7桁にならなければ元の数字列を返す。 */
export function normalizeZip(s: string): string {
  return toHalfWidthAlnum(s).replace(/[^0-9]/g, "");
}

export function formatZip(zip: string): string {
  return zip.length === 7 ? `${zip.slice(0, 3)}-${zip.slice(3)}` : zip;
}
