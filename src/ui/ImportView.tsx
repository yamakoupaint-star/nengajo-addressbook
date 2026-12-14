import { useState } from "react";
import type { Contact, ContactInput } from "../core/types";
import { decodeJapaneseCsv } from "../core/csv";
import { duplicateKey, parseAddressFile, type ImportPreview, type ImportFormat } from "../core/fudegurume";
import { formatZip } from "../core/text";

interface Props {
  existing: Contact[];
  onImport: (contacts: ContactInput[]) => Promise<void>;
}

export function ImportView({ existing, onImport }: Props) {
  const [preview, setPreview] = useState<(ImportPreview & { fileName: string; dupes: Set<number>; format: ImportFormat }) | null>(null);
  const [error, setError] = useState("");
  const [skipDupes, setSkipDupes] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async (file: File) => {
    setError("");
    try {
      const p = parseAddressFile(decodeJapaneseCsv(new Uint8Array(await file.arrayBuffer())));
      const keys = new Set(existing.map(duplicateKey));
      const dupes = new Set(p.contacts.flatMap((c, i) => (keys.has(duplicateKey(c)) ? [i] : [])));
      setPreview({ ...p, fileName: file.name, dupes });
    } catch (e) {
      setPreview(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const target = preview ? preview.contacts.filter((_, i) => !(skipDupes && preview.dupes.has(i))) : [];

  return (
    <div className="panel">
      <h2>筆ぐるめから取り込み（CSV・Jアドレス形式）</h2>
      <ol className="steps">
        <li>筆ぐるめで住所録を開き、「住所録の書き出し」から「Jアドレス形式（.jad）」または「CSV形式」で保存します。</li>
        <li>下のボタンでそのファイルを選び、内容を確認してから取り込みます。形式は自動で見分けます。</li>
      </ol>
      <input type="file" accept=".jad,.JAD,.csv,text/csv" onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
      {error && <p className="error">{error}</p>}
      {preview && (
        <>
          <p>
            <b>{preview.fileName}</b>（{preview.format === "jaddress" ? "Jアドレス形式" : "CSV形式"}）：{preview.contacts.length}件を読み込みました。
            {preview.skipped.length > 0 && `名前が空の${preview.skipped.length}行は飛ばします（${preview.skipped.map((s) => s.line).join("・")}行目）。`}
            {preview.dupes.size > 0 && `すでに登録済みと同じ宛先が${preview.dupes.size}件あります。`}
          </p>
          {preview.dupes.size > 0 && (
            <label className="check"><input type="checkbox" checked={skipDupes} onChange={(e) => setSkipDupes(e.target.checked)} /> 登録済みと同じ宛先は取り込まない</label>
          )}
          <div className="table-wrap short">
            <table>
              <thead><tr><th>氏名</th><th>ふりがな</th><th>宛先</th><th>郵便番号</th><th>住所</th><th>連名</th></tr></thead>
              <tbody>
                {preview.contacts.map((c, i) => (
                  <tr key={i} className={preview.dupes.has(i) ? "dupe" : ""}>
                    <td>{c.lastName} {c.firstName} {c.honorific}</td>
                    <td>{c.lastKana} {c.firstKana}</td>
                    <td>{c.sendTo === "office" ? "会社" : "自宅"}</td>
                    <td>{formatZip(c.sendTo === "office" ? c.officeZip : c.homeZip)}</td>
                    <td>{c.sendTo === "office" ? `${c.company} ${c.officeAddress1} ${c.officeAddress2}` : `${c.homeAddress1} ${c.homeAddress2}`}</td>
                    <td>{c.joints.map((j) => `${j.firstName} ${j.honorific}`).join("・")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">取り込まない列：{preview.unknownColumns.join("、") || "なし"}</p>
          <button className="primary" disabled={busy || target.length === 0} onClick={async () => {
            setBusy(true);
            try { await onImport(target); setPreview(null); } finally { setBusy(false); }
          }}>{busy ? "取り込み中…" : `${target.length}件を取り込む`}</button>
        </>
      )}
    </div>
  );
}
