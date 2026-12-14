import type { Contact, ContactInput, Mailing, PrintSettings, Sender } from "../core/types";
import { planFromPreviousYear } from "../core/mailing";
import type { Backup, Repo } from "./repo";

interface State {
  nextId: number;
  contacts: Contact[];
  mailings: Mailing[];
  years: number[];
  sender: Sender | null;
  settings: PrintSettings | null;
}

const KEY = "nengajo-dev-state";

/** 画面確認用。ブラウザの localStorage に保存する（アプリ版では使わない）。 */
export class LocalRepo implements Repo {
  private s: State;
  constructor(private storage: Storage | null = typeof localStorage !== "undefined" ? localStorage : null) {
    const raw = this.storage?.getItem(KEY);
    this.s = raw ? JSON.parse(raw) : { nextId: 1, contacts: [], mailings: [], years: [], sender: null, settings: null };
  }
  private save() { this.storage?.setItem(KEY, JSON.stringify(this.s)); }

  async listContacts() { return structuredClone(this.s.contacts); }
  async saveContact(input: ContactInput, id?: number) {
    if (id !== undefined) {
      this.s.contacts = this.s.contacts.map((c) => (c.id === id ? { ...structuredClone(input), id } : c));
    } else {
      id = this.s.nextId++;
      this.s.contacts.push({ ...structuredClone(input), id });
      for (const y of this.s.years) this.s.mailings.push({ contactId: id, year: y, planned: input.active, printedAt: null, sentAt: null, receivedAt: null, mourning: false, note: "" });
    }
    this.save();
    return id;
  }
  async deleteContact(id: number) {
    this.s.contacts = this.s.contacts.filter((c) => c.id !== id);
    this.s.mailings = this.s.mailings.filter((m) => m.contactId !== id);
    this.save();
  }
  async importContacts(inputs: ContactInput[]) {
    for (const i of inputs) await this.saveContact(i);
    return inputs.length;
  }
  async listYears() { return [...this.s.years].sort((a, b) => b - a); }
  async openYear(year: number) {
    if (!this.s.years.includes(year)) {
      const active = this.s.contacts.filter((c) => c.active).map((c) => c.id);
      const prevYear = Math.max(...this.s.years.filter((y) => y < year), -Infinity);
      const prev = new Map(this.s.mailings.filter((m) => m.year === prevYear).map((m) => [m.contactId, m]));
      const planned = planFromPreviousYear(active, prev, year);
      if (prev.size === 0) planned.forEach((m) => (m.planned = true)); // 最初の年度は全員を送付予定にする
      this.s.mailings.push(...planned);
      this.s.years.push(year);
      this.save();
    }
    return new Map(this.s.mailings.filter((m) => m.year === year).map((m) => [m.contactId, structuredClone(m)]));
  }
  async saveMailing(m: Mailing) {
    const i = this.s.mailings.findIndex((x) => x.contactId === m.contactId && x.year === m.year);
    if (i >= 0) this.s.mailings[i] = structuredClone(m); else this.s.mailings.push(structuredClone(m));
    this.save();
  }
  async listMailingsForContact(id: number) {
    return this.s.mailings.filter((m) => m.contactId === id).sort((a, b) => b.year - a.year).map((m) => structuredClone(m));
  }
  async exportAll(): Promise<Backup> {
    return { app: "nengajo", version: 1, createdAt: new Date().toISOString(), contacts: structuredClone(this.s.contacts),
      years: [...this.s.years], mailings: structuredClone(this.s.mailings), sender: this.s.sender, settings: this.s.settings };
  }
  async restoreAll(b: Backup) {
    this.s = { nextId: Math.max(0, ...b.contacts.map((c) => c.id)) + 1, contacts: structuredClone(b.contacts), mailings: structuredClone(b.mailings),
      years: [...b.years], sender: b.sender, settings: b.settings };
    this.save();
  }
  async getSender() { return this.s.sender; }
  async saveSender(s: Sender) { this.s.sender = s; this.save(); }
  async getSettings() { return this.s.settings; }
  async saveSettings(s: PrintSettings) { this.s.settings = s; this.save(); }
}
