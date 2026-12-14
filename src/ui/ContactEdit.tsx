import { useState } from "react";
import type { ContactInput, JointName, Mailing } from "../core/types";
import { formatZip, normalizeZip } from "../core/text";
import { lookupZip } from "../core/zipLookup";

interface Props {
  initial: ContactInput;
  id?: number;
  history?: Mailing[];
  onSave: (c: ContactInput, id?: number) => void;
  onDelete?: (id: number) => void;
  onClose: () => void;
}

export function ContactEdit({ initial, id, history, onSave, onDelete, onClose }: Props) {
  const [c, setC] = useState<ContactInput>(initial);
  const set = <K extends keyof ContactInput>(k: K, v: ContactInput[K]) => setC({ ...c, [k]: v });
  const setJoint = (i: number, j: Partial<JointName>) => set("joints", c.joints.map((x, k) => (k === i ? { ...x, ...j } : x)));
  const text = (k: keyof ContactInput, label: string, wide = false) => (
    <label className={wide ? "wide" : ""}>
      <span>{label}</span>
      <input value={String(c[k] ?? "")} onChange={(e) => set(k, e.target.value as never)} />
    </label>
  );
  const [zipMsg, setZipMsg] = useState<{ kind: "home" | "office"; text: string; choices: string[] } | null>(null);
  const fillAddress = async (kind: "home" | "office") => {
    const zipKey = kind === "home" ? "homeZip" : "officeZip";
    const addrKey = kind === "home" ? "homeAddress1" : "officeAddress1";
    const found = await lookupZip(c[zipKey]);
    if (found === null) { setZipMsg({ kind, text: "郵便番号データがアプリに入っていません（README の「郵便番号データ」を参照）。", choices: [] }); return; }
    if (found.length === 0) { setZipMsg({ kind, text: "該当する住所が見つかりません。郵便番号を確かめてください。", choices: [] }); return; }
    setC({ ...c, [addrKey]: found[0] });
    setZipMsg(found.length > 1 ? { kind, text: "候補が複数あります。", choices: found } : null);
  };
  const zip = (k: "homeZip" | "officeZip", label: string) => {
    const kind = k === "homeZip" ? "home" : "office";
    const addrKey = kind === "home" ? "homeAddress1" : "officeAddress1";
    return (
      <>
        <label>
          <span>{label}</span>
          <input value={formatZip(c[k])} onChange={(e) => set(k, normalizeZip(e.target.value))} placeholder="100-0001" />
        </label>
        <div className="zip-tools">
          <button disabled={c[k].length !== 7} onClick={() => fillAddress(kind)}>住所を自動入力</button>
          {zipMsg?.kind === kind && (
            <span className="hint">
              {zipMsg.text}
              {zipMsg.choices.length > 1 && (
                <select value={c[addrKey]} onChange={(e) => set(addrKey, e.target.value)}>
                  {zipMsg.choices.map((x) => <option key={x}>{x}</option>)}
                </select>
              )}
            </span>
          )}
        </div>
      </>
    );
  };
  const valid = c.lastName.trim() !== "";

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{id === undefined ? "宛先の新規登録" : "宛先の編集"}</h2>
        <div className="form">
          {text("lastName", "姓")}{text("firstName", "名")}
          {text("lastKana", "せい（ふりがな）")}{text("firstKana", "めい（ふりがな）")}
          <label><span>敬称</span>
            <select value={c.honorific} onChange={(e) => set("honorific", e.target.value)}>
              {["様", "御中", "先生", "殿"].map((h) => <option key={h}>{h}</option>)}
            </select>
          </label>
          <label><span>宛先</span>
            <select value={c.sendTo} onChange={(e) => set("sendTo", e.target.value as ContactInput["sendTo"])}>
              <option value="home">自宅</option><option value="office">会社</option>
            </select>
          </label>
          <h3 className="wide">自宅</h3>
          {zip("homeZip", "郵便番号")}
          {text("homeAddress1", "住所1", true)}{text("homeAddress2", "住所2（建物名・部屋番号）", true)}
          <h3 className="wide">会社</h3>
          {text("company", "会社名")}{text("companyKana", "会社名ふりがな")}
          {text("department", "部署")}{text("title", "役職")}
          {zip("officeZip", "郵便番号")}
          {text("officeAddress1", "住所1", true)}{text("officeAddress2", "住所2（ビル名・階）", true)}
          <h3 className="wide">その他</h3>
          {text("category", "分類")}{text("phone", "電話")}
          {text("note", "メモ", true)}
          <label className="check wide"><input type="checkbox" checked={!c.active} onChange={(e) => set("active", !e.target.checked)} /> 休止中（送付予定から外す）</label>
          <h3 className="wide">連名</h3>
          {c.joints.map((j, i) => (
            <div className="joint wide" key={i}>
              <input value={j.firstName} placeholder="名" onChange={(e) => setJoint(i, { firstName: e.target.value })} />
              <select value={j.honorific} onChange={(e) => setJoint(i, { honorific: e.target.value })}>
                {["様", "くん", "ちゃん", "殿"].map((h) => <option key={h}>{h}</option>)}
              </select>
              <label className="check"><input type="checkbox" checked={j.print} onChange={(e) => setJoint(i, { print: e.target.checked })} /> 印刷する</label>
              <button onClick={() => set("joints", c.joints.filter((_, k) => k !== i))}>削除</button>
            </div>
          ))}
          {c.joints.length < 5 && (
            <button className="wide-btn" onClick={() => set("joints", [...c.joints, { firstName: "", firstKana: "", honorific: "様", print: true }])}>＋ 連名を追加</button>
          )}
          {history && history.length > 0 && (
            <>
              <h3 className="wide">送受信履歴</h3>
              <table className="wide history">
                <thead><tr><th>年度</th><th>送付予定</th><th>印刷</th><th>投函</th><th>受信</th><th>喪中</th></tr></thead>
                <tbody>
                  {history.map((m) => (
                    <tr key={m.year}>
                      <td>{m.year}年</td><td>{m.planned ? "○" : "−"}</td><td>{m.printedAt ? "済" : "−"}</td>
                      <td>{m.sentAt ?? "−"}</td><td>{m.receivedAt ?? "−"}</td><td>{m.mourning ? "喪中" : "−"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="actions">
          {id !== undefined && onDelete && (
            <button className="danger" onClick={() => { if (confirm("この宛先を削除しますか？送受信の記録も消えます。")) onDelete(id); }}>削除</button>
          )}
          <span className="spacer" />
          <button onClick={onClose}>閉じる</button>
          <button className="primary" disabled={!valid} onClick={() => onSave({ ...c, joints: c.joints.filter((j) => j.firstName.trim()) }, id)}>保存</button>
        </div>
      </div>
    </div>
  );
}
