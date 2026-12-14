import Database from "@tauri-apps/plugin-sql";
import type { Contact, ContactInput, JointName, Mailing, PrintSettings, Sender } from "../core/types";
import { planFromPreviousYear } from "../core/mailing";
import type { Backup, Repo } from "./repo";
import { SCHEMA } from "./schema";

type Row = Record<string, any>;

const CONTACT_COLS = [
  ["last_name", "lastName"], ["first_name", "firstName"], ["last_kana", "lastKana"], ["first_kana", "firstKana"],
  ["honorific", "honorific"], ["send_to", "sendTo"], ["home_zip", "homeZip"], ["home_address1", "homeAddress1"],
  ["home_address2", "homeAddress2"], ["company", "company"], ["company_kana", "companyKana"], ["department", "department"],
  ["title", "title"], ["office_zip", "officeZip"], ["office_address1", "officeAddress1"], ["office_address2", "officeAddress2"],
  ["phone", "phone"], ["email", "email"], ["category", "category"], ["note", "note"], ["active", "active"], ["source", "source"],
] as const;

function toMailing(r: Row): Mailing {
  return {
    contactId: r.contact_id, year: r.year, planned: !!r.planned, printedAt: r.printed_at, sentAt: r.sent_at,
    receivedAt: r.received_at, mourning: !!r.mourning, note: r.note,
  };
}

/** アプリ版の保存先。PCのアプリ用フォルダに nengajo.db（SQLite）を1つ作る。 */
export class SqliteRepo implements Repo {
  private constructor(private db: Database) {}

  static async open(): Promise<SqliteRepo> {
    const db = await Database.load("sqlite:nengajo.db");
    await db.execute("PRAGMA foreign_keys = ON");
    for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await db.execute(stmt);
    return new SqliteRepo(db);
  }

  async listContacts(): Promise<Contact[]> {
    const rows = await this.db.select<Row[]>("SELECT * FROM contacts ORDER BY last_kana, first_kana, id");
    const joints = await this.db.select<Row[]>("SELECT * FROM joint_names ORDER BY contact_id, sort_order");
    const byContact = new Map<number, JointName[]>();
    for (const j of joints) {
      const list = byContact.get(j.contact_id) ?? [];
      list.push({ firstName: j.first_name, firstKana: j.first_kana, honorific: j.honorific, print: !!j.print });
      byContact.set(j.contact_id, list);
    }
    return rows.map((r) => {
      const c: any = { id: r.id, joints: byContact.get(r.id) ?? [] };
      for (const [col, key] of CONTACT_COLS) c[key] = r[col];
      c.active = !!r.active;
      return c as Contact;
    });
  }

  private values(input: ContactInput): unknown[] {
    return CONTACT_COLS.map(([, key]) => (key === "active" ? (input.active ? 1 : 0) : (input as any)[key]));
  }

  private async writeJoints(id: number, joints: JointName[]) {
    await this.db.execute("DELETE FROM joint_names WHERE contact_id = $1", [id]);
    for (const [i, j] of joints.entries()) {
      await this.db.execute(
        "INSERT INTO joint_names (contact_id, first_name, first_kana, honorific, print, sort_order) VALUES ($1,$2,$3,$4,$5,$6)",
        [id, j.firstName, j.firstKana, j.honorific, j.print ? 1 : 0, i + 1],
      );
    }
  }

  async saveContact(input: ContactInput, id?: number): Promise<number> {
    const vals = this.values(input);
    if (id !== undefined) {
      const sets = CONTACT_COLS.map(([col], i) => `${col} = $${i + 1}`).join(", ");
      await this.db.execute(`UPDATE contacts SET ${sets}, updated_at = datetime('now','localtime') WHERE id = $${vals.length + 1}`, [...vals, id]);
    } else {
      const cols = CONTACT_COLS.map(([col]) => col).join(", ");
      const ph = CONTACT_COLS.map((_, i) => `$${i + 1}`).join(", ");
      const res = await this.db.execute(`INSERT INTO contacts (${cols}) VALUES (${ph})`, vals);
      id = res.lastInsertId as number;
      // 既にある年度にも行を作る（有効な宛先は送付予定にする）
      await this.db.execute(
        "INSERT INTO mailings (contact_id, year, planned) SELECT $1, year, $2 FROM years",
        [id, input.active ? 1 : 0],
      );
    }
    await this.writeJoints(id, input.joints);
    return id;
  }

  async deleteContact(id: number) {
    // 接続プールでは PRAGMA foreign_keys が接続ごとのため、関連する行も明示的に消す
    await this.db.execute("DELETE FROM joint_names WHERE contact_id = $1", [id]);
    await this.db.execute("DELETE FROM mailings WHERE contact_id = $1", [id]);
    await this.db.execute("DELETE FROM contacts WHERE id = $1", [id]);
  }

  async importContacts(inputs: ContactInput[]) {
    // plugin-sql は接続プールのため明示トランザクションは使わず1件ずつ書く（500件で数秒程度の想定）
    for (const i of inputs) await this.saveContact(i);
    return inputs.length;
  }

  async listYears() {
    const rows = await this.db.select<Row[]>("SELECT year FROM years ORDER BY year DESC");
    return rows.map((r) => r.year as number);
  }

  async openYear(year: number) {
    const exists = await this.db.select<Row[]>("SELECT 1 FROM years WHERE year = $1", [year]);
    if (exists.length === 0) {
      const prevRows = await this.db.select<Row[]>(
        "SELECT * FROM mailings WHERE year = (SELECT MAX(year) FROM years WHERE year < $1)", [year],
      );
      const prev = new Map(prevRows.map((r) => [r.contact_id as number, toMailing(r)]));
      const active = (await this.db.select<Row[]>("SELECT id FROM contacts WHERE active = 1")).map((r) => r.id as number);
      const planned = planFromPreviousYear(active, prev, year);
      if (prev.size === 0) planned.forEach((m) => (m.planned = true)); // 最初の年度は全員を送付予定にする
      await this.db.execute("INSERT INTO years (year) VALUES ($1)", [year]);
      for (const m of planned) await this.saveMailing(m);
    }
    const rows = await this.db.select<Row[]>("SELECT * FROM mailings WHERE year = $1", [year]);
    return new Map(rows.map((r) => [r.contact_id as number, toMailing(r)]));
  }

  async saveMailing(m: Mailing) {
    await this.db.execute(
      `INSERT INTO mailings (contact_id, year, planned, printed_at, sent_at, received_at, mourning, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (contact_id, year) DO UPDATE SET planned = $3, printed_at = $4, sent_at = $5, received_at = $6, mourning = $7, note = $8`,
      [m.contactId, m.year, m.planned ? 1 : 0, m.printedAt, m.sentAt, m.receivedAt, m.mourning ? 1 : 0, m.note],
    );
  }

  async listMailingsForContact(id: number) {
    const rows = await this.db.select<Row[]>("SELECT * FROM mailings WHERE contact_id = $1 ORDER BY year DESC", [id]);
    return rows.map(toMailing);
  }

  async exportAll(): Promise<Backup> {
    const mailings = (await this.db.select<Row[]>("SELECT * FROM mailings ORDER BY year, contact_id")).map(toMailing);
    return { app: "nengajo", version: 1, createdAt: new Date().toISOString(), contacts: await this.listContacts(),
      years: await this.listYears(), mailings, sender: await this.getSender(), settings: await this.getSettings() };
  }

  async restoreAll(b: Backup) {
    for (const t of ["mailings", "joint_names", "contacts", "years", "sender", "settings"]) await this.db.execute(`DELETE FROM ${t}`);
    await this.db.execute("DELETE FROM sqlite_sequence WHERE name IN ('contacts','joint_names')").catch(() => undefined);
    for (const y of b.years) await this.db.execute("INSERT INTO years (year) VALUES ($1)", [y]);
    for (const c of b.contacts) {
      const { id, ...input } = c;
      const cols = CONTACT_COLS.map(([col]) => col).join(", ");
      const ph = CONTACT_COLS.map((_, i) => `$${i + 2}`).join(", ");
      await this.db.execute(`INSERT INTO contacts (id, ${cols}) VALUES ($1, ${ph})`, [id, ...this.values(input)]);
      await this.writeJoints(id, input.joints);
    }
    for (const m of b.mailings) await this.saveMailing(m);
    if (b.sender) await this.saveSender(b.sender);
    if (b.settings) await this.saveSettings(b.settings);
  }

  private async getJson<T>(table: "sender" | "settings"): Promise<T | null> {
    const rows = await this.db.select<Row[]>(`SELECT json FROM ${table} WHERE id = 1`);
    return rows.length ? (JSON.parse(rows[0].json) as T) : null;
  }
  private async setJson(table: "sender" | "settings", v: unknown) {
    await this.db.execute(`INSERT INTO ${table} (id, json) VALUES (1, $1) ON CONFLICT (id) DO UPDATE SET json = $1`, [JSON.stringify(v)]);
  }
  getSender() { return this.getJson<Sender>("sender"); }
  saveSender(s: Sender) { return this.setJson("sender", s); }
  getSettings() { return this.getJson<PrintSettings>("settings"); }
  saveSettings(s: PrintSettings) { return this.setJson("settings", s); }
}
