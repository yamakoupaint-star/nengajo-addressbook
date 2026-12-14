import { useState } from "react";
import type { PrintSettings, Sender } from "../core/types";
import { formatZip, normalizeZip } from "../core/text";

interface Props {
  sender: Sender;
  settings: PrintSettings;
  onSave: (s: Sender, p: PrintSettings) => void;
}

export function SenderView({ sender, settings, onSave }: Props) {
  const [s, setS] = useState(sender);
  const [p, setP] = useState(settings);
  const field = (k: keyof Sender, label: string, wide = false) => (
    <label className={wide ? "wide" : ""}><span>{label}</span>
      <input value={k === "zip" ? formatZip(s.zip) : s[k]} onChange={(e) => setS({ ...s, [k]: k === "zip" ? normalizeZip(e.target.value) : e.target.value })} />
    </label>
  );
  return (
    <div className="panel">
      <h2>差出人と印刷設定</h2>
      <div className="form">
        <h3 className="wide">差出人（すべての宛名に同じものを印刷）</h3>
        {field("company", "会社名")}<div />
        {field("representativeTitle", "代表者の役職")}{field("representativeName", "代表者の氏名")}
        {field("zip", "郵便番号")}<div />
        {field("address1", "住所1", true)}{field("address2", "住所2（ビル名・階）", true)}
        {field("phone", "電話")}{field("fax", "FAX")}
        <h3 className="wide">印刷設定</h3>
        <label><span>フォント</span>
          <select value={p.font} onChange={(e) => setP({ ...p, font: e.target.value })}>
            {["Yu Mincho", "MS Mincho", "HG正楷書体-PRO", "HG行書体", "Noto Serif JP"].map((f) => <option key={f}>{f}</option>)}
          </select>
        </label>
        <label><span>番地の書き方</span>
          <select value={p.numberStyle} onChange={(e) => setP({ ...p, numberStyle: e.target.value as PrintSettings["numberStyle"] })}>
            <option value="kanji">一丁目二番三号</option><option value="no">一の二の三</option>
          </select>
        </label>
        <label><span>左右の補正（mm、右が＋）</span>
          <input type="number" step="0.1" value={p.offsetXmm} onChange={(e) => setP({ ...p, offsetXmm: Number(e.target.value) })} />
        </label>
        <label><span>上下の補正（mm、下が＋）</span>
          <input type="number" step="0.1" value={p.offsetYmm} onChange={(e) => setP({ ...p, offsetYmm: Number(e.target.value) })} />
        </label>
      </div>
      <div className="actions"><span className="spacer" /><button className="primary" onClick={() => onSave(s, p)}>保存</button></div>
    </div>
  );
}
