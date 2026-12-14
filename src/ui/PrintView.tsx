import { useState } from "react";
import { createPortal } from "react-dom";
import type { Contact, Mailing, PrintSettings, Sender } from "../core/types";
import { Postcard } from "./Postcard";

interface Props {
  contacts: Contact[];
  mailings: Map<number, Mailing>;
  sender: Sender | null;
  settings: PrintSettings;
  onMarkPrinted: (ids: number[]) => Promise<void>;
}

type Range = "unprinted" | "planned" | "all";

export function PrintView({ contacts, mailings, sender, settings, onMarkPrinted }: Props) {
  const [range, setRange] = useState<Range>("unprinted");
  const [index, setIndex] = useState(0);
  const targets = contacts.filter((c) => {
    const m = mailings.get(c.id);
    if (!c.active || m?.mourning) return false;
    if (range === "all") return true;
    if (range === "planned") return !!m?.planned;
    return !!m?.planned && !m.printedAt;
  });
  const i = Math.min(index, Math.max(0, targets.length - 1));
  const current = targets[i];

  return (
    <div className="panel print-view">
      <div className="print-controls">
        <h2>宛名印刷</h2>
        <label><span>印刷範囲</span>
          <select value={range} onChange={(e) => { setRange(e.target.value as Range); setIndex(0); }}>
            <option value="unprinted">送付予定のうち未印刷のみ</option>
            <option value="planned">送付予定すべて</option>
            <option value="all">有効な宛先すべて</option>
          </select>
        </label>
        <p>{targets.length}枚が対象です（喪中・休止中は除きます）。</p>
        {!sender?.company && <p className="error">差出人が未設定です。「差出人・印刷設定」で入力してください。</p>}
        <div className="pager">
          <button disabled={i <= 0} onClick={() => setIndex(i - 1)}>◀ 前へ</button>
          <span>{targets.length ? `${i + 1} / ${targets.length}` : "0 / 0"}</span>
          <button disabled={i >= targets.length - 1} onClick={() => setIndex(i + 1)}>次へ ▶</button>
        </div>
        <button className="primary big" disabled={!targets.length} onClick={() => window.print()}>
          {targets.length}枚を印刷する
        </button>
        <p className="hint">
          用紙サイズは「はがき（100×148mm）」、余白なし・倍率100%で印刷してください。
          最初は1枚だけ普通紙に試し刷りし、ずれは「差出人・印刷設定」の補正値で直します。
        </p>
        <button disabled={!targets.length} onClick={() => onMarkPrinted(targets.map((c) => c.id))}>
          印刷できたので{targets.length}枚を「印刷済」にする
        </button>
      </div>
      <div className="preview">
        {current ? <Postcard contact={current} sender={sender} settings={settings} guides /> : <p>印刷する宛先がありません。</p>}
      </div>
      {createPortal(
        <div className="print-root">
          {targets.map((c) => <Postcard key={c.id} contact={c} sender={sender} settings={settings} guides={false} />)}
        </div>,
        document.body,
      )}
    </div>
  );
}
