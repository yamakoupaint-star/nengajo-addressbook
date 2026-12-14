import { toCsv } from "./csv";
import { formatZip } from "./text";
import type { Contact, Mailing } from "./types";

/** 住所録をCSV（Excelで開けるようBOM付きUTF-8）にする。年度の送付・受信の状況も付ける。 */
export function contactsToCsv(contacts: Contact[], mailings: Map<number, Mailing>, year: number): string {
  const header = [
    "姓", "名", "せい", "めい", "敬称", "宛先", "自宅郵便番号", "自宅住所1", "自宅住所2", "会社名", "部署", "役職",
    "会社郵便番号", "会社住所1", "会社住所2", "電話", "メール", "分類", "連名", "メモ", "状態",
    `${year}年 送付予定`, `${year}年 印刷`, `${year}年 投函`, `${year}年 受信`, `${year}年 喪中`,
  ];
  const yn = (v: unknown) => (v ? "○" : "");
  const rows = contacts.map((c) => {
    const m = mailings.get(c.id);
    return [
      c.lastName, c.firstName, c.lastKana, c.firstKana, c.honorific, c.sendTo === "office" ? "会社" : "自宅",
      formatZip(c.homeZip), c.homeAddress1, c.homeAddress2, c.company, c.department, c.title,
      formatZip(c.officeZip), c.officeAddress1, c.officeAddress2, c.phone, c.email, c.category,
      c.joints.map((j) => `${j.firstName} ${j.honorific}`).join("・"), c.note, c.active ? "有効" : "休止",
      yn(m?.planned), m?.printedAt ?? "", m?.sentAt ?? "", m?.receivedAt ?? "", yn(m?.mourning),
    ];
  });
  return "﻿" + toCsv([header, ...rows]);
}

/** 読み込んだJSONがこのアプリのバックアップか確かめる。 */
export function isBackup(v: unknown): v is import("../data/repo").Backup {
  const b = v as Record<string, unknown>;
  return !!b && b.app === "nengajo" && b.version === 1 && Array.isArray(b.contacts) && Array.isArray(b.mailings) && Array.isArray(b.years);
}
