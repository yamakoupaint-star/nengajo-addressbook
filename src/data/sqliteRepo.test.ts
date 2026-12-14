/**
 * アプリ版の保存処理（SqliteRepo）を、本物の SQLite（Node 組み込みの node:sqlite）で検証する。
 * @tauri-apps/plugin-sql の Database を、同じ呼び出し方（$1 形式の引数、execute/select）の代役に差し替える。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { emptyContact, type ContactInput } from "../core/types";

vi.mock("@tauri-apps/plugin-sql", () => {
  class FakeDatabase {
    db = new DatabaseSync(":memory:");
    static async load() { return new FakeDatabase(); }
    private conv(sql: string) { return sql.replace(/\$(\d+)/g, "?$1"); }
    async execute(sql: string, params: unknown[] = []) {
      const r = this.db.prepare(this.conv(sql)).run(...(params as never[]));
      return { rowsAffected: Number(r.changes), lastInsertId: Number(r.lastInsertRowid) };
    }
    async select(sql: string, params: unknown[] = []) {
      return this.db.prepare(this.conv(sql)).all(...(params as never[])).map((r) => ({ ...r }));
    }
  }
  return { default: FakeDatabase };
});

const { SqliteRepo } = await import("./sqliteRepo");

const person = (last: string, extra: Partial<ContactInput> = {}): ContactInput => ({ ...emptyContact(), lastName: last, lastKana: last, ...extra });

describe("SqliteRepo（本物のSQLiteで検証）", () => {
  let repo: Awaited<ReturnType<typeof SqliteRepo.open>>;
  beforeEach(async () => { repo = await SqliteRepo.open(); });

  it("宛先と連名を保存して読み戻す・更新する", async () => {
    const id = await repo.saveContact(person("山田", {
      firstName: "太郎", sendTo: "office", company: "株式会社サンプル", active: true,
      joints: [{ firstName: "花子", firstKana: "はなこ", honorific: "様", print: true }, { firstName: "一郎", firstKana: "", honorific: "くん", print: false }],
    }));
    let [c] = await repo.listContacts();
    expect(c.id).toBe(id);
    expect([c.lastName, c.firstName, c.sendTo, c.company, c.active]).toEqual(["山田", "太郎", "office", "株式会社サンプル", true]);
    expect(c.joints.map((j) => [j.firstName, j.honorific, j.print])).toEqual([["花子", "様", true], ["一郎", "くん", false]]);

    await repo.saveContact({ ...c, firstName: "次郎", active: false, joints: [] }, id);
    [c] = await repo.listContacts();
    expect([c.firstName, c.active, c.joints.length]).toEqual(["次郎", false, 0]);
  });

  it("年度を作ると前年の結果から送付予定が入り、履歴が取れる", async () => {
    const a = await repo.saveContact(person("あ"));
    const b = await repo.saveContact(person("い"));
    const y1 = await repo.openYear(2026);
    expect([y1.get(a)!.planned, y1.get(b)!.planned]).toEqual([true, true]);
    await repo.saveMailing({ ...y1.get(a)!, sentAt: "2025-12-20", printedAt: "2025-12-10 10:00" });
    await repo.saveMailing({ ...y1.get(b)!, planned: false });

    const later = await repo.saveContact(person("う")); // 年度がある状態で追加
    const y2 = await repo.openYear(2027);
    expect(y2.get(a)!.planned).toBe(true);
    expect(y2.get(b)!.planned).toBe(false);
    expect(y2.has(later)).toBe(true);
    expect(await repo.listYears()).toEqual([2027, 2026]);

    const hist = await repo.listMailingsForContact(a);
    expect(hist.map((m) => [m.year, m.sentAt])).toEqual([[2027, null], [2026, "2025-12-20"]]);
    // 同じ年度をもう一度開いても作り直さない
    await repo.saveMailing({ ...y2.get(b)!, mourning: true });
    expect((await repo.openYear(2027)).get(b)!.mourning).toBe(true);
  });

  it("削除すると連名と記録も消える", async () => {
    const id = await repo.saveContact(person("消", { joints: [{ firstName: "x", firstKana: "", honorific: "様", print: true }] }));
    await repo.openYear(2027);
    await repo.deleteContact(id);
    expect(await repo.listContacts()).toEqual([]);
    expect(await repo.listMailingsForContact(id)).toEqual([]);
  });

  it("差出人・設定の保存", async () => {
    expect(await repo.getSender()).toBeNull();
    await repo.saveSender({ company: "株式会社サンプル", representativeTitle: "代表取締役", representativeName: "見本 次郎", zip: "1500001", address1: "東京都渋谷区", address2: "", phone: "", fax: "" });
    await repo.saveSender({ company: "株式会社サンプル2", representativeTitle: "", representativeName: "", zip: "", address1: "", address2: "", phone: "", fax: "" });
    expect((await repo.getSender())!.company).toBe("株式会社サンプル2");
    await repo.saveSettings({ font: "MS Mincho", offsetXmm: 0.5, offsetYmm: -0.3, numberStyle: "no" });
    expect(await repo.getSettings()).toEqual({ font: "MS Mincho", offsetXmm: 0.5, offsetYmm: -0.3, numberStyle: "no" });
  });

  it("バックアップして別のデータベースに復元すると同じになる", async () => {
    const a = await repo.saveContact(person("山田", { joints: [{ firstName: "花子", firstKana: "", honorific: "様", print: true }] }));
    await repo.saveContact(person("鈴木"));
    const y = await repo.openYear(2027);
    await repo.saveMailing({ ...y.get(a)!, receivedAt: "2027-01-01" });
    await repo.saveSettings({ font: "Yu Mincho", offsetXmm: 1, offsetYmm: 0, numberStyle: "kanji" });
    const backup = JSON.parse(JSON.stringify(await repo.exportAll()));

    const other = await SqliteRepo.open();
    await other.saveContact(person("消える"));
    await other.openYear(2030);
    await other.restoreAll(backup);
    const again = await other.exportAll();
    expect({ ...again, createdAt: "" }).toEqual({ ...backup, createdAt: "" });
    // 復元後に追加しても id がぶつからない
    const n = await other.saveContact(person("新規"));
    expect((await other.listContacts()).map((c) => c.id).sort()).toEqual([1, 2, n].sort());
  });

  it("500件の取り込み", async () => {
    const list = Array.from({ length: 500 }, (_, i) => person(`宛先${i}`, { homeZip: "1000001", homeAddress1: "東京都千代田区千代田1-1", joints: i % 3 ? [] : [{ firstName: "花子", firstKana: "", honorific: "様", print: true }] }));
    const t = performance.now();
    expect(await repo.importContacts(list)).toBe(500);
    const ms = performance.now() - t;
    console.log(`500件の取り込み: ${Math.round(ms)}ms（テスト用SQLite）`);
    expect((await repo.listContacts()).length).toBe(500);
  });
});
