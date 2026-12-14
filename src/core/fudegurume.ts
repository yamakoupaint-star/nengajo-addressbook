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

/** 筆ぐるめの「住所録の書き出し（CSV）」を読み、取り込み前の確認用データにする。 */
export function parseFudegurume(text: string): ImportPreview {
  const rows = parseCsv(text);
  if (rows.length === 0) throw new Error("CSVが空です。");
  const header = rows[0].map((h) => h.trim());
  for (const r of REQUIRED) {
    if (!header.includes(r)) throw new Error(`筆ぐるめのCSVではないようです（「${r}」列がありません）。`);
  }
  const idx = (name: string) => header.indexOf(name);
  const known = new Set(USED);
  const unknownColumns = header.filter((h) => !known.has(h));

  const contacts: ContactInput[] = [];
  const skipped: ImportPreview["skipped"] = [];
  rows.slice(1).forEach((r, i) => {
    const get = (name: string) => { const k = idx(name); return k >= 0 && k < r.length ? r[k].trim() : ""; };
    const line = i + 2;
    const name = get("名前");
    if (!name) { skipped.push({ line, reason: "名前が空" }); return; }

    const c = emptyContact();
    const n = splitName(name);
    const kana = splitName(kataToHira(get("氏名読み")));
    c.lastName = n.last; c.firstName = n.first;
    c.lastKana = kana.last; c.firstKana = kana.first;
    c.homeZip = normalizeZip(get("自宅郵便番号"));
    c.homeAddress1 = get("自宅住所");
    c.phone = get("自宅電話番号") || get("自宅携帯番号") || get("会社電話番号");
    c.email = get("自宅E-Mailアドレス") || get("会社E-Mailアドレス");
    c.company = get("会社名");
    c.companyKana = kataToHira(get("会社名読み"));
    c.officeZip = normalizeZip(get("会社郵便番号"));
    c.officeAddress1 = get("会社住所");
    c.department = [get("所属1"), get("所属2")].filter(Boolean).join(" ");
    c.title = get("役職");
    c.note = get("メモ");
    c.source = "fudegurume";
    // 会社住所があり自宅住所がない場合だけ会社宛を初期値にする
    c.sendTo = c.officeAddress1 && !c.homeAddress1 ? "office" : "home";
    c.honorific = get("敬称") || (c.sendTo === "office" && !n.first ? "御中" : "様");

    const joints: JointName[] = [];
    for (let k = 1; k <= 5; k++) {
      const j = get(`連名${k}`);
      if (!j) continue; // 連名が空なら敬称だけ入っていても取り込まない
      const jn = splitName(j);
      joints.push({ firstName: jn.first || jn.last, firstKana: "", honorific: get(`敬称${k}`) || "様", print: true });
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
