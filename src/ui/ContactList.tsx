import { useMemo, useState } from "react";
import type { Contact, Mailing } from "../core/types";
import { formatZip } from "../core/text";
import { needsReply } from "../core/mailing";

interface Props {
  contacts: Contact[];
  mailings: Map<number, Mailing>;
  onEdit: (c: Contact) => void;
  onMailing: (m: Mailing) => void;
}

type Filter = "all" | "planned" | "unprinted" | "reply" | "mourning" | "inactive";
const today = () => new Date().toISOString().slice(0, 10);

export function ContactList({ contacts, mailings, onEdit, onMailing }: Props) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const cats = useMemo(() => [...new Set(contacts.map((c) => c.category).filter(Boolean))].sort(), [contacts]);

  const rows = contacts.filter((c) => {
    const m = mailings.get(c.id);
    const text = [c.lastName, c.firstName, c.lastKana, c.firstKana, c.company, c.companyKana, c.homeAddress1, c.officeAddress1].join(" ");
    if (q && !text.includes(q.trim())) return false;
    if (cat && c.category !== cat) return false;
    switch (filter) {
      case "planned": return !!m?.planned;
      case "unprinted": return !!m?.planned && !m.printedAt;
      case "reply": return !!m && needsReply(m);
      case "mourning": return !!m?.mourning;
      case "inactive": return !c.active;
      default: return true;
    }
  });

  const toggle = (c: Contact, key: "planned" | "sentAt" | "receivedAt" | "mourning") => {
    const m = mailings.get(c.id);
    if (!m) return;
    const next = { ...m };
    if (key === "planned") next.planned = !m.planned;
    else if (key === "mourning") { next.mourning = !m.mourning; if (next.mourning) next.planned = false; }
    else next[key] = m[key] ? null : today();
    onMailing(next);
  };

  const planned = contacts.filter((c) => mailings.get(c.id)?.planned).length;
  const printed = contacts.filter((c) => mailings.get(c.id)?.planned && mailings.get(c.id)?.printedAt).length;
  const received = contacts.filter((c) => mailings.get(c.id)?.receivedAt).length;

  return (
    <div className="list">
      <div className="toolbar">
        <input className="search" placeholder="検索（氏名・会社名・ふりがな・住所）" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">分類：すべて</option>
          {cats.map((x) => <option key={x}>{x}</option>)}
        </select>
        <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
          <option value="all">すべて表示</option>
          <option value="planned">送付予定のみ</option>
          <option value="unprinted">送付予定で未印刷</option>
          <option value="reply">届いたのに未送付（返信が必要）</option>
          <option value="mourning">喪中</option>
          <option value="inactive">休止中の宛先</option>
        </select>
        <span className="counts">全{contacts.length}件 ／ 送付予定 {planned} ／ 印刷済 {printed} ／ 受信 {received}</span>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>氏名</th><th>宛先</th><th>郵便番号</th><th>住所</th><th>分類</th>
              <th className="c">送付予定</th><th className="c">印刷</th><th className="c">投函</th><th className="c">受信</th><th className="c">喪中</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const m = mailings.get(c.id);
              const office = c.sendTo === "office";
              return (
                <tr key={c.id} className={!c.active ? "inactive" : m?.mourning ? "mourning" : ""} onDoubleClick={() => onEdit(c)}>
                  <td className="name">
                    {c.lastName} {c.firstName} {c.honorific}
                    {c.joints.length > 0 && <span className="joints">（連名 {c.joints.map((j) => `${j.firstName} ${j.honorific}`).join("・")}）</span>}
                    {office && c.company && <div className="sub">{c.company}</div>}
                  </td>
                  <td>{office ? "会社" : "自宅"}</td>
                  <td>{formatZip(office ? c.officeZip : c.homeZip)}</td>
                  <td>{office ? c.officeAddress1 : c.homeAddress1}</td>
                  <td>{c.category}</td>
                  <td className="c"><input type="checkbox" aria-label="送付予定" checked={!!m?.planned} disabled={!m} onChange={() => toggle(c, "planned")} /></td>
                  <td className="c">{m?.printedAt ? "済" : "−"}</td>
                  <td className="c"><input type="checkbox" aria-label="投函" checked={!!m?.sentAt} disabled={!m} onChange={() => toggle(c, "sentAt")} /></td>
                  <td className="c"><input type="checkbox" aria-label="受信" checked={!!m?.receivedAt} disabled={!m} onChange={() => toggle(c, "receivedAt")} /></td>
                  <td className="c"><input type="checkbox" aria-label="喪中" checked={!!m?.mourning} disabled={!m} onChange={() => toggle(c, "mourning")} /></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={10} className="empty">該当する宛先がありません。「筆ぐるめ取り込み」または「新規登録」から追加してください。</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="hint">行をダブルクリックすると編集できます。チェック欄はその場で保存されます。</p>
    </div>
  );
}
