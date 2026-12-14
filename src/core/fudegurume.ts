import { parseCsv } from "./csv";
import { emptyContact, type ContactInput, type JointName } from "./types";
import { kataToHira, normalizeZip, splitName } from "./text";

export interface ImportPreview {
  contacts: ContactInput[];
  skipped: { line: number; reason: string }[];
  unknownColumns: string[];
}

/** このアプリが使う筆ぐるめの列。これ以外の列（マーク・誕生日など）は読み飛ばす。 */
const USED = [
  "名前", "氏名読み", "敬称", "自宅郵便番号", "自宅住所", "自宅電話番号", "自宅携帯番号", "自宅E-Mailアドレス",
  "会社名", "会社名読み", "会社郵便番号", "会社住所", "所属1", "所属2", "役職", "会社電話番号", "会社E-Mailアドレス",
  "連名1", "敬称1", "連名2", "敬称2", "連名3", "敬称3", "連名4", "敬称4", "連名5", "敬称5", "メモ",
];
const REQUIRED = ["名前"];

export type ImportFormat = "fudegurume-csv" | "jaddress";

/** ファイルの中身から形式を判定する（Jアドレス形式は行頭に "T","I","JADR","D" の印が付く）。 */
export function detectFormat(text: string): ImportFormat {
  const first = parseCsv(text.slice(0, 2000))[0]?.[0]?.trim();
  return first === "T" || first === "JADR" ? "jaddress" : "fudegurume-csv";
}

/** 筆ぐるめのCSVまたはJアドレス形式（.jad）を読み、取り込み前の確認用データにする。 */
export function parseAddressFile(text: string): ImportPreview & { format: ImportFormat } {
  const format = detectFormat(text);
  return { ...(format === "jaddress" ? parseJAddress(text) : parseFudegurume(text)), format };
}

/**
 * Jアドレス形式（.jad）。筆ぐるめなどが書き出す。
 * "T" 行が見出し（筆ぐるめCSVと同じ項目名）、"I" 行が項目コード、"JADR" 行が版、"D" 行がデータ。
 */
export function parseJAddress(text: string): ImportPreview {
  const rows = parseCsv(text);
  const t = rows.find((r) => r[0]?.trim() === "T");
  if (!t) throw new Error("Jアドレス形式の見出し行（T行）がありません。");
  const data: { line: number; cells: string[] }[] = [];
  rows.forEach((r, i) => { if (r[0]?.trim() === "D") data.push({ line: i + 1, cells: r.slice(1) }); });
  return mapRows(t.slice(1), data);
}

/** 筆ぐるめの「住所録の書き出し（CSV）」を読み、取り込み前の確認用データにする。 */
export function parseFudegurume(text: string): ImportPreview {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error("CSVが空です。");
  return mapRows(rows[0], rows.slice(1).map((cells, i) => ({ line: i + 2, cells })));
}

const ORG = /^(株式会社|有限会社|合同会社|合資会社|合名会社|(?:一般|公益)?(?:社団|財団)法人|社会福祉法人|学校法人|医療法人|宗教法人|特定非営利活動法人|NPO法人|独立行政法人)|(株式会社|有限会社|合同会社|事務所|協会|組合|学校|園|病院|医院|クリニック|役所|役場|店)$/;

/** 名前が会社・団体名かどうか（敬称が「御中」、または法人名の形）。 */
export function looksLikeOrganization(name: string, honorific: string): boolean {
  return honorific === "御中" || ORG.test(name.replace(/[\s\u3000]+/g, ""));
}

/** 住所に入っている改行（実際の改行、または文字の「\n」）で1行目と2行目に分ける。 */
export function splitStoredAddress(addr: string): [string, string] {
  const parts = addr.split(/\r?\n|\\n/).map((x) => x.trim()).filter(Boolean);
  return [parts[0] ?? "", parts.slice(1).join(" ")];
}

function mapRows(rawHeader: string[], data: { line: number; cells: string[] }[]): ImportPreview {
  const header = rawHeader.map((h) => h.trim());
  for (const r of REQUIRED) {
    if (!header.includes(r)) throw new Error(`筆ぐるめのCSVではないようです（「${r}」列がありません）。`);
  }
  const idx = (name: string) => header.indexOf(name);
  const known = new Set(USED);
  const unknownColumns = header.filter((h) => !known.has(h));

  const contacts: ContactInput[] = [];
  const skipped: ImportPreview["skipped"] = [];
  data.forEach(({ line, cells: r }) => {
    const get = (name: string) => { const k = idx(name); return k >= 0 && k < r.length ? r[k].trim() : ""; };
    const name = get("名前");
    if (!name) { skipped.push({ line, reason: "名前が空" }); return; }

    const c = emptyContact();
    const givenHonorific = get("敬称");
    const org = looksLikeOrganization(name, givenHonorific);
    // 会社・団体名は姓と名に分けず、そのまま1つの名前として扱う
    const n = org ? { last: name.replace(/[\s\u3000]+/g, "\u3000"), first: "" } : splitName(name);
    const kana = org ? { last: kataToHira(get("氏名読み")).replace(/[\s\u3000]+/g, ""), first: "" } : splitName(kataToHira(get("氏名読み")));
    c.lastName = n.last; c.firstName = n.first;
    c.lastKana = kana.last; c.firstKana = kana.first;
    c.homeZip = normalizeZip(get("自宅郵便番号"));
    [c.homeAddress1, c.homeAddress2] = splitStoredAddress(get("自宅住所"));
    c.phone = get("自宅電話番号") || get("自宅携帯番号") || get("会社電話番号");
    c.email = get("自宅E-Mailアドレス") || get("会社E-Mailアドレス");
    c.company = get("会社名");
    c.companyKana = kataToHira(get("会社名読み"));
    c.officeZip = normalizeZip(get("会社郵便番号"));
    [c.officeAddress1, c.officeAddress2] = splitStoredAddress(get("会社住所"));
    c.department = [get("所属1"), get("所属2")].filter(Boolean).join(" ");
    c.title = get("役職");
    c.note = get("メモ");
    c.source = "fudegurume";
    // 会社住所があり自宅住所がない場合だけ会社宛を初期値にする
    c.sendTo = c.officeAddress1 && !c.homeAddress1 ? "office" : "home";
    // 敬称が空の団体（連名側に「御中」がある場合など）は敬称なしのままにする
    c.honorific = givenHonorific || (org ? "" : c.sendTo === "office" && !n.first ? "御中" : "様");

    const joints: JointName[] = [];
    for (let k = 1; k <= 5; k++) {
      const j = get(`連名${k}`);
      if (!j) continue; // 連名が空なら敬称だけ入っていても取り込まない
      const jn = splitName(j);
      const jh = get(`敬称${k}`) || "様";
      // 団体の連名（部署名・施設名など）は分けずにそのまま使う
      const jname = org || jh === "御中" ? j.trim().replace(/[\s\u3000]+/g, "\u3000") : jn.first || jn.last;
      joints.push({ firstName: jname, firstKana: "", honorific: jh, print: true });
    }
    c.joints = joints;
    contacts.push(c);
  });
  return { contacts, skipped, unknownColumns };
}

/** 重複チェック用のキー（姓名＋郵便番号）。 */
export function duplicateKey(c: Pick<ContactInput, "lastName" | "firstName" | "homeZip" | "officeZip" | "company">): string {
  return [c.lastName, c.firstName, c.company, c.homeZip || c.officeZip].join("|");
}
