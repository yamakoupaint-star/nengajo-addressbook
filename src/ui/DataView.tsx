import { useEffect, useState } from "react";
import type { Contact, Mailing } from "../core/types";
import { contactsToCsv, isBackup } from "../core/export";
import { zipDataAvailable } from "../core/zipLookup";
import { saveTextFile } from "../data/files";
import type { Backup } from "../data/repo";

interface Props {
  contacts: Contact[];
  mailings: Map<number, Mailing>;
  year: number;
  onBackup: () => Promise<Backup>;
  onRestore: (b: Backup) => Promise<void>;
  flash: (m: string) => void;
}

const stamp = () => new Date().toISOString().slice(0, 10).replace(/-/g, "");

export function DataView({ contacts, mailings, year, onBackup, onRestore, flash }: Props) {
  const [zipOk, setZipOk] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { zipDataAvailable().then(setZipOk); }, []);

  return (
    <div className="panel">
      <h2>データ管理</h2>

      <h3>CSV書き出し</h3>
      <p>住所録と{year}年の送付・受信の状況をCSVに書き出します。Excelでそのまま開けます。</p>
      <button onClick={async () => {
        if (await saveTextFile(`住所録_${year}年_${stamp()}.csv`, contactsToCsv(contacts, mailings, year), "CSV", "csv")) flash("CSVを書き出しました。");
      }}>CSVに書き出す（{contacts.length}件）</button>

      <h3>バックアップ</h3>
      <p>宛先・全年度の送受信記録・差出人・印刷設定をまとめて1つのファイルに保存します。年に一度、印刷を始める前に保存しておくと安心です。</p>
      <button className="primary" onClick={async () => {
        const b = await onBackup();
        if (await saveTextFile(`年賀状住所録_バックアップ_${stamp()}.json`, JSON.stringify(b, null, 1), "バックアップ", "json")) flash("バックアップを保存しました。");
      }}>バックアップを保存する</button>

      <h3>バックアップから復元</h3>
      <p className="error">復元すると、いまのデータはすべてバックアップの内容に置き換わります。</p>
      <input type="file" accept=".json,application/json" onChange={async (e) => {
        setError("");
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        try {
          const b = JSON.parse(await f.text());
          if (!isBackup(b)) throw new Error("このアプリのバックアップファイルではありません。");
          if (!confirm(`${b.createdAt.slice(0, 10)} のバックアップ（宛先${b.contacts.length}件）で、いまのデータを置き換えますか？`)) return;
          await onRestore(b);
          flash("バックアップから復元しました。");
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        }
      }} />
      {error && <p className="error">{error}</p>}

      <h3>郵便番号データ</h3>
      <p>
        {zipOk === null ? "確認中…" : zipOk
          ? "郵便番号データが入っています。宛先の編集画面で「住所を自動入力」が使えます。"
          : "郵便番号データが入っていません。アプリを作るときに npm run zipdata を実行すると入ります（README参照）。"}
      </p>
    </div>
  );
}
