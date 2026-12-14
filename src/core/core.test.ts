import { describe, expect, it } from "vitest";
import { parseCsv, toCsv, decodeJapaneseCsv } from "./csv";
import { parseFudegurume } from "./fudegurume";
import { numberToKanji, toVerticalAddress, digitsToKanji, splitAddressLines } from "./address";
import { kataToHira, splitName, normalizeZip } from "./text";
import { planFromPreviousYear, needsReply, emptyMailing } from "./mailing";

// 筆ぐるめの書き出しと同じ60列の見出し（値はすべて架空）
const HEADER = "名前,旧姓,氏名読み,敬称,自宅郵便番号,自宅住所,自宅電話番号,自宅FAX番号,自宅携帯番号,自宅E-Mailアドレス,自宅URL,自宅項目1,自宅項目2,自宅項目3,自宅項目4,自宅項目5,会社名,会社名読み,会社郵便番号,会社住所,所属1,所属2,役職,会社電話番号,会社FAX番号,会社携帯電話番号,会社E-Mailアドレス,会社URL,会社項目1,会社項目2,会社項目3,会社項目4,会社項目5,誕生日,年齢,星座,性別,血液型,連名1,旧姓1,敬称1,連名2,敬称2,連名3,敬称3,連名4,敬称4,連名5,敬称5,メモ,マーク１の項目名,マーク２の項目名,マーク３の項目名,マーク４の項目名,マーク５の項目名,マーク１のチェック,マーク２のチェック,マーク３のチェック,マーク４のチェック,マーク５のチェック";
const cols = HEADER.split(",");
function row(values: Record<string, string>): string {
  return cols.map((c) => values[c] ?? (c.startsWith("敬称") && c !== "敬称" ? "様" : c.startsWith("マーク") ? (c.endsWith("チェック") ? "×" : c.slice(0, 4).replace("１", "1")) : "")).join(",");
}

describe("CSV", () => {
  it("引用符・改行・カンマを扱える", () => {
    expect(parseCsv('a,"b,c","d""e"\r\n"x\ny",z\r\n')).toEqual([["a", "b,c", 'd"e'], ["x\ny", "z"]]);
  });
  it("書き出して読み戻すと同じになる", () => {
    const rows = [["名前", "住所"], ["山田 太郎", "東京都,千代田区"]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
  it("Shift-JISを読める", () => {
    expect(decodeJapaneseCsv(new Uint8Array([0x96, 0xbc, 0x91, 0x4f]))).toBe("名前");
  });
});

describe("筆ぐるめ取り込み", () => {
  const text = [
    HEADER,
    row({ 名前: "山田 太郎", 氏名読み: "ヤマダ タロウ", 敬称: "様", 自宅郵便番号: "1000001", 自宅住所: "東京都千代田区千代田1-1", 連名1: "花子" }),
    row({ 名前: "佐藤　花子", 氏名読み: "サトウ　ハナコ", 敬称: "様", 会社名: "株式会社サンプル", 会社郵便番号: "530-0001", 会社住所: "大阪府大阪市北区梅田1-1", 所属1: "営業部", 役職: "部長" }),
    row({ 名前: "", 自宅住所: "名前なし" }),
  ].join("\r\n");
  const p = parseFudegurume(text);

  it("名前・読み・住所を分けて取り込む", () => {
    expect(p.contacts).toHaveLength(2);
    const a = p.contacts[0];
    expect([a.lastName, a.firstName, a.lastKana, a.firstKana]).toEqual(["山田", "太郎", "やまだ", "たろう"]);
    expect(a.homeZip).toBe("1000001");
    expect(a.sendTo).toBe("home");
    expect(a.joints).toEqual([{ firstName: "花子", firstKana: "", honorific: "様", print: true }]);
  });
  it("会社住所だけの宛先は会社宛になる", () => {
    const b = p.contacts[1];
    expect([b.lastName, b.firstName]).toEqual(["佐藤", "花子"]);
    expect(b.sendTo).toBe("office");
    expect(b.officeZip).toBe("5300001");
    expect(b.department).toBe("営業部");
    expect(b.title).toBe("部長");
    expect(b.joints).toEqual([]);
  });
  it("名前が空の行は飛ばして行番号を返す", () => {
    expect(p.skipped).toEqual([{ line: 4, reason: "名前が空" }]);
  });
  it("マーク列などは取り込まない列として報告する", () => {
    expect(p.unknownColumns).toContain("マーク１のチェック");
    expect(p.unknownColumns).toContain("誕生日");
  });
  it("筆ぐるめ以外のCSVはエラー", () => {
    expect(() => parseFudegurume("a,b\n1,2")).toThrow();
  });
});

describe("文字の変換", () => {
  it("カタカナをひらがなに", () => expect(kataToHira("ヤマダ ヴ")).toBe("やまだ ゔ"));
  it("姓名の分割", () => expect(splitName(" 鈴木  一郎 ")).toEqual({ last: "鈴木", first: "一郎" }));
  it("郵便番号の正規化", () => expect(normalizeZip("〒１００－０００１")).toBe("1000001"));
  it("漢数字", () => {
    expect(["1", "10", "12", "20", "35", "105", "2026"].map(numberToKanji)).toEqual(["一", "十", "十二", "二十", "三十五", "一〇五", "二〇二六"]);
  });
  it("縦書き住所（丁目番号）", () => {
    expect(toVerticalAddress("東京都千代田区千代田1-2-3", "kanji")).toBe("東京都千代田区千代田一丁目二番三号");
    expect(toVerticalAddress("大阪府大阪市北区梅田１－１", "kanji")).toBe("大阪府大阪市北区梅田一の一");
    expect(toVerticalAddress("横浜市西区12-3-45", "no")).toBe("横浜市西区十二の三の四十五");
  });
  it("住所1の建物名を2行目に分ける", () => {
    expect(splitAddressLines("横浜市西区2-3-1 サンプルタワー1201", "")).toEqual(["横浜市西区2-3-1", "サンプルタワー1201"]);
    expect(splitAddressLines("横浜市西区2-3-1 A棟", "別の住所2")).toEqual(["横浜市西区2-3-1 A棟", "別の住所2"]);
    expect(splitAddressLines("千代田区千代田1-1", "")).toEqual(["千代田区千代田1-1", ""]);
  });
  it("部屋番号", () => expect(digitsToKanji("サンプルビル101")).toBe("サンプルビル一〇一"));
});

describe("年度の送付予定", () => {
  it("前年に出したか届いた相手を予定にする", () => {
    const prev = new Map([
      [1, { ...emptyMailing(1, 2026), sentAt: "2025-12-20" }],
      [2, { ...emptyMailing(2, 2026), receivedAt: "2026-01-01" }],
      [3, emptyMailing(3, 2026)],
    ]);
    expect(planFromPreviousYear([1, 2, 3, 4], prev, 2027).map((m) => m.planned)).toEqual([true, true, false, false]);
  });
  it("届いたのに出していない相手", () => {
    expect(needsReply({ ...emptyMailing(1, 2027), receivedAt: "2027-01-02" })).toBe(true);
    expect(needsReply({ ...emptyMailing(1, 2027), receivedAt: "2027-01-02", sentAt: "2026-12-20" })).toBe(false);
  });
});

import { parseKenAll, cleanTown, chunkByPrefix } from "./zipdata";
describe("郵便番号データ", () => {
  const csv = [
    '13101,"100  ","1000000","ﾄｳｷｮｳﾄ","ﾁﾖﾀﾞｸ","ｲｶﾆｹｲｻｲｶﾞﾅｲﾊﾞｱｲ","東京都","千代田区","以下に掲載がない場合",0,0,0,0,0,0',
    '13101,"100  ","1000001","ﾄｳｷｮｳﾄ","ﾁﾖﾀﾞｸ","ﾁﾖﾀﾞ","東京都","千代田区","千代田",0,0,0,0,0,0',
    '01101,"064  ","0640941","ﾎｯｶｲﾄﾞｳ","ｻｯﾎﾟﾛｼﾁｭｳｵｳｸ","ｱｻﾋｶﾞｵｶ","北海道","札幌市中央区","旭ケ丘（１丁目",0,0,1,0,0,0',
    '01101,"064  ","0640941","ﾎｯｶｲﾄﾞｳ","ｻｯﾎﾟﾛｼﾁｭｳｵｳｸ","ｱｻﾋｶﾞｵｶ","北海道","札幌市中央区","～６丁目）",0,0,1,0,0,0',
    '25443,"52202","5220200","ｼｶﾞｹﾝ","ｲﾇｶﾐｸﾞﾝﾀｶﾞﾁｮｳ","ｲﾁｴﾝ","滋賀県","犬上郡多賀町","多賀町一円",0,0,0,0,0,0',
    '13104,"160  ","1600023","ﾄｳｷｮｳﾄ","ｼﾝｼﾞｭｸｸ","ﾆｼｼﾝｼﾞｭｸ(ﾂｷﾞﾉﾋﾞﾙｦﾉｿﾞｸ)","東京都","新宿区","西新宿（次のビルを除く）",0,0,1,0,0,0',
    '13104,"160  ","1600023","ﾄｳｷｮｳﾄ","ｼﾝｼﾞｭｸｸ","ﾆｼｼﾝｼﾞｭｸ","東京都","新宿区","西新宿",0,0,1,0,0,0',
  ].join("\r\n");
  const m = parseKenAll(csv);
  it("定型文やかっこ書きを除く", () => {
    expect(m.get("1000000")).toEqual([["東京都", "千代田区", ""]]);
    expect(m.get("1000001")).toEqual([["東京都", "千代田区", "千代田"]]);
    expect(m.get("0640941")).toEqual([["北海道", "札幌市中央区", "旭ケ丘"]]);
    expect(m.get("5220200")).toEqual([["滋賀県", "犬上郡多賀町", ""]]);
    expect(m.get("1600023")).toEqual([["東京都", "新宿区", "西新宿"]]);
    expect(cleanTown("大通西（１～１９丁目）")).toBe("大通西");
  });
  it("上3桁ごとに分ける", () => {
    expect([...chunkByPrefix(m).keys()].sort()).toEqual(["064", "100", "160", "522"]);
  });
});

import { contactsToCsv, isBackup } from "./export";
import { emptyContact } from "./types";
describe("書き出し", () => {
  it("BOM付きCSVで年度の状況も出す", () => {
    const c = { ...emptyContact(), id: 1, lastName: "山田", firstName: "太郎", homeZip: "1000001", joints: [{ firstName: "花子", firstKana: "", honorific: "様", print: true }] };
    const csv = contactsToCsv([c], new Map([[1, { ...emptyMailing(1, 2027), planned: true, receivedAt: "2027-01-02" }]]), 2027);
    expect(csv.startsWith("﻿")).toBe(true);
    const rows = parseCsv(csv.slice(1));
    expect(rows[0]).toContain("2027年 受信");
    expect(rows[1].slice(0, 2)).toEqual(["山田", "太郎"]);
    expect(rows[1]).toContain("100-0001");
    expect(rows[1]).toContain("花子 様");
    expect(rows[1]).toContain("2027-01-02");
  });
  it("バックアップの判定", () => {
    expect(isBackup({ app: "nengajo", version: 1, contacts: [], mailings: [], years: [] })).toBe(true);
    expect(isBackup({ foo: 1 })).toBe(false);
  });
});

import { parseAddressFile, detectFormat, looksLikeOrganization, splitStoredAddress } from "./fudegurume";
describe("Jアドレス形式", () => {
  // 筆ぐるめが書き出す .jad と同じ構成（値はすべて架空）
  const T = ["T", ...HEADER.split(",").slice(0, 50), "暑中見舞い", "年賀状", "お中元", "お歳暮", "喪中", "クリスマス", "礼状", ...HEADER.split(",").slice(50)];
  const I = ["I", ...T.slice(1).map((_, i) => `C${i}`)];
  const d = (v: Record<string, string>) => ["D", ...T.slice(1).map((h) => v[h] ?? (/^敬称\d$/.test(h) ? "様" : ""))];
  const q = (r: string[]) => r.map((x) => (x === "" ? "" : `"${x}"`)).join(",");
  const text = [
    q(T), q(I), q(["JADR", "1.0", "筆ぐるめ 25", "筆ぐるめ 25"]),
    q(d({ 名前: "山田 太郎", 氏名読み: "ヤマダ タロウ", 敬称: "様", 自宅郵便番号: "1000001", 自宅住所: "東京都千代田区千代田1-1\\nサンプルハイツ101", 連名1: "花子 " })),
    q(d({ 名前: "株式会社 サンプル商事", 氏名読み: "カブシキガイシャサンプルショウジ", 敬称: "御中", 自宅郵便番号: "1500001", 自宅住所: "東京都渋谷区神宮前1-1" })),
    q(d({ 名前: "社会福祉法人 見本会", 氏名読み: "シャカイフクシホウジンミホンカイ", 自宅郵便番号: "2200012", 自宅住所: "横浜市西区1-1", 連名1: "見本保育園 ", 敬称1: "御中" })),
  ].join("\r\n");

  it("形式を自動で見分ける", () => {
    expect(detectFormat(text)).toBe("jaddress");
    expect(detectFormat(HEADER + "\r\n")).toBe("fudegurume-csv");
  });
  const p = parseAddressFile(text);
  it("D行を取り込み、住所の\\nで2行に分ける", () => {
    expect(p.format).toBe("jaddress");
    expect(p.contacts).toHaveLength(3);
    const a = p.contacts[0];
    expect([a.lastName, a.firstName, a.homeAddress1, a.homeAddress2]).toEqual(["山田", "太郎", "東京都千代田区千代田1-1", "サンプルハイツ101"]);
    expect(a.joints.map((j) => [j.firstName, j.honorific])).toEqual([["花子", "様"]]);
  });
  it("会社・団体名は姓名に分けない", () => {
    const b = p.contacts[1];
    expect([b.lastName, b.firstName, b.honorific]).toEqual(["株式会社　サンプル商事", "", "御中"]);
    const c = p.contacts[2];
    expect([c.lastName, c.firstName, c.honorific]).toEqual(["社会福祉法人　見本会", "", ""]);
    expect(c.joints.map((j) => [j.firstName, j.honorific])).toEqual([["見本保育園", "御中"]]);
  });
  it("判定と住所分割", () => {
    expect(looksLikeOrganization("佐藤 花子", "様")).toBe(false);
    expect(looksLikeOrganization("見本町役場", "")).toBe(true);
    expect(splitStoredAddress("A市1-1\\nBビル")).toEqual(["A市1-1", "Bビル"]);
    expect(splitStoredAddress("A市1-1")).toEqual(["A市1-1", ""]);
  });
});
