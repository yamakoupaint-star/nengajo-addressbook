import type { Contact, ContactInput, Mailing, PrintSettings, Sender } from "../core/types";

/** バックアップファイルの中身（全データ）。 */
export interface Backup {
  app: "nengajo";
  version: 1;
  createdAt: string;
  contacts: Contact[];
  years: number[];
  mailings: Mailing[];
  sender: Sender | null;
  settings: PrintSettings | null;
}

/** 住所録の保存先。アプリ版は SQLite、ブラウザでの画面確認用は localStorage を使う。 */
export interface Repo {
  listContacts(): Promise<Contact[]>;
  saveContact(input: ContactInput, id?: number): Promise<number>;
  deleteContact(id: number): Promise<void>;
  importContacts(inputs: ContactInput[]): Promise<number>;
  listYears(): Promise<number[]>;
  /** 年度が無ければ前年の結果から送付予定を作ってから返す。 */
  openYear(year: number): Promise<Map<number, Mailing>>;
  saveMailing(m: Mailing): Promise<void>;
  /** その宛先の全年度の記録（新しい年度が先）。 */
  listMailingsForContact(id: number): Promise<Mailing[]>;
  exportAll(): Promise<Backup>;
  /** いまのデータをすべて消して、バックアップの内容に置き換える。 */
  restoreAll(b: Backup): Promise<void>;
  getSender(): Promise<Sender | null>;
  saveSender(s: Sender): Promise<void>;
  getSettings(): Promise<PrintSettings | null>;
  saveSettings(s: PrintSettings): Promise<void>;
}

export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function openRepo(): Promise<Repo> {
  if (isTauri()) {
    const { SqliteRepo } = await import("./sqliteRepo");
    return SqliteRepo.open();
  }
  const { LocalRepo } = await import("./localRepo");
  return new LocalRepo();
}
