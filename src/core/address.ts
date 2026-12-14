import type { NumberStyle } from "./types";
import { toHalfWidthAlnum } from "./text";

const KANJI_DIGITS = ["〇", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** 1〜99 は「十」を使った読み方、それ以上は1桁ずつ（例: 12→十二, 105→一〇五）。 */
export function numberToKanji(n: string): string {
  const v = Number(n);
  if (n.length <= 2 && v >= 1 && v <= 99) {
    const tens = Math.floor(v / 10), ones = v % 10;
    return (tens === 0 ? "" : (tens === 1 ? "" : KANJI_DIGITS[tens]) + "十") + (ones === 0 ? "" : KANJI_DIGITS[ones]);
  }
  return [...n].map((d) => KANJI_DIGITS[Number(d)]).join("");
}

const DASH = /[-－‐−―ー]/;
const CHOME3 = new RegExp(`(\\d+)${DASH.source}(\\d+)${DASH.source}(\\d+)(?!\\d)`);
const NUMS = new RegExp(`(\\d+)((?:${DASH.source}\\d+)*)`, "g");

/**
 * 縦書き用に住所の数字を漢数字にする。
 * - kanji: 「1-2-3」を「一丁目二番三号」にする（3つ組のときだけ。2つ組は「の」でつなぐ）
 * - no:    「1-2-3」を「一の二の三」にする
 */
export function toVerticalAddress(address: string, style: NumberStyle): string {
  let s = toHalfWidthAlnum(address);
  if (style === "kanji") {
    s = s.replace(CHOME3, (_m, a, b, c) => `${numberToKanji(a)}丁目${numberToKanji(b)}番${numberToKanji(c)}号`);
  }
  s = s.replace(NUMS, (_m, first: string, rest: string) => {
    const parts = [first, ...rest.split(DASH).filter(Boolean)];
    return parts.map(numberToKanji).join("の");
  });
  return s;
}

/** 部屋番号など、桁をそのまま漢数字にする（101→一〇一）。 */
export function digitsToKanji(s: string): string {
  return toHalfWidthAlnum(s).replace(/\d/g, (d) => KANJI_DIGITS[Number(d)]);
}

/** 住所1にスペース区切りで建物名まで入っている場合（筆ぐるめからの取り込みに多い）、2行に分ける。 */
export function splitAddressLines(address1: string, address2: string): [string, string] {
  if (address2.trim()) return [address1.trim(), address2.trim()];
  const m = address1.trim().match(/^(\S+)[\s　]+(.+)$/);
  return m ? [m[1], m[2].trim()] : [address1.trim(), ""];
}
