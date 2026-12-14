import { describe, expect, it } from "vitest";
import { LocalRepo } from "./localRepo";
import { emptyContact } from "../core/types";

describe("保存とバックアップ（画面確認用の保存先で検証）", () => {
  it("年度・履歴・バックアップ復元", async () => {
    const r = new LocalRepo(null);
    const a = await r.saveContact({ ...emptyContact(), lastName: "山田" });
    const b = await r.saveContact({ ...emptyContact(), lastName: "鈴木" });
    const y1 = await r.openYear(2026);
    expect([...y1.values()].every((m) => m.planned)).toBe(true); // 最初の年度は全員送付予定
    await r.saveMailing({ ...y1.get(a)!, sentAt: "2025-12-20" });
    await r.saveMailing({ ...y1.get(b)!, planned: false });
    const y2 = await r.openYear(2027);
    expect(y2.get(a)!.planned).toBe(true);
    expect(y2.get(b)!.planned).toBe(false);
    expect((await r.listMailingsForContact(a)).map((m) => m.year)).toEqual([2027, 2026]);

    const backup = await r.exportAll();
    const r2 = new LocalRepo(null);
    await r2.saveContact({ ...emptyContact(), lastName: "消える" });
    await r2.restoreAll(JSON.parse(JSON.stringify(backup)));
    expect((await r2.listContacts()).map((c) => c.lastName)).toEqual(["山田", "鈴木"]);
    expect(await r2.listYears()).toEqual([2027, 2026]);
    const c = await r2.saveContact({ ...emptyContact(), lastName: "新規" });
    expect(c).toBe(3);
  });
});
