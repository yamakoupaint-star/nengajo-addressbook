import { useCallback, useEffect, useState } from "react";
import type { Contact, ContactInput, Mailing, PrintSettings, Sender } from "./core/types";
import { defaultPrintSettings, emptyContact, emptySender } from "./core/types";
import { openRepo, isTauri, type Repo } from "./data/repo";
import { ContactList } from "./ui/ContactList";
import { ContactEdit } from "./ui/ContactEdit";
import { ImportView } from "./ui/ImportView";
import { SenderView } from "./ui/SenderView";
import { PrintView } from "./ui/PrintView";
import { DataView } from "./ui/DataView";
import "./styles.css";

type Tab = "list" | "print" | "import" | "sender" | "data";

/** 10月以降は翌年の年賀状、それ以前はその年の年賀状を初期の年度にする。 */
function defaultYear(now = new Date()): number {
  return now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
}

export default function App() {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("list");
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [year, setYear] = useState(defaultYear());
  const [years, setYears] = useState<number[]>([]);
  const [mailings, setMailings] = useState<Map<number, Mailing>>(new Map());
  const [sender, setSender] = useState<Sender | null>(null);
  const [settings, setSettings] = useState<PrintSettings>(defaultPrintSettings());
  const [editing, setEditing] = useState<{ input: ContactInput; id?: number; history?: Mailing[] } | null>(null);
  const [message, setMessage] = useState("");

  const reload = useCallback(async (r: Repo, y: number) => {
    setContacts(await r.listContacts());
    setMailings(await r.openYear(y));
    setYears(await r.listYears());
  }, []);

  useEffect(() => {
    openRepo()
      .then(async (r) => {
        setRepo(r);
        setSender(await r.getSender());
        setSettings((await r.getSettings()) ?? defaultPrintSettings());
        await reload(r, year);
      })
      .catch((e) => setError(String(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flash = (m: string) => { setMessage(m); setTimeout(() => setMessage(""), 4000); };

  if (error) return <div className="fatal">データを開けませんでした：{error}</div>;
  if (!repo) return <div className="fatal">読み込み中…</div>;

  const changeYear = async (y: number) => { setYear(y); await reload(repo, y); };
  const saveMailing = async (m: Mailing) => {
    await repo.saveMailing(m);
    setMailings(new Map(mailings).set(m.contactId, m));
  };

  return (
    <div className="app">
      <header>
        <h1>年賀状住所録</h1>
        <label className="year">年度
          <select value={year} onChange={(e) => changeYear(Number(e.target.value))}>
            {[...new Set([...years, year, defaultYear(), defaultYear() + 1])].sort((a, b) => b - a).map((y) => <option key={y} value={y}>{y}年</option>)}
          </select>
        </label>
        <nav>
          <button className={tab === "list" ? "on" : ""} onClick={() => setTab("list")}>住所録一覧</button>
          <button className={tab === "print" ? "on" : ""} onClick={() => setTab("print")}>宛名印刷</button>
          <button className={tab === "import" ? "on" : ""} onClick={() => setTab("import")}>筆ぐるめ取り込み</button>
          <button className={tab === "sender" ? "on" : ""} onClick={() => setTab("sender")}>差出人・印刷設定</button>
          <button className={tab === "data" ? "on" : ""} onClick={() => setTab("data")}>データ管理</button>
        </nav>
        <button className="primary" onClick={() => setEditing({ input: emptyContact() })}>＋ 新規登録</button>
      </header>
      {!isTauri() && <div className="devnote">画面確認用モード（ブラウザ）：データはこのブラウザ内にだけ保存されます。</div>}
      {message && <div className="flash">{message}</div>}
      <main>
        {tab === "list" && (
          <ContactList contacts={contacts} mailings={mailings} onMailing={saveMailing}
            onEdit={async (c) => { const { id, ...input } = c; setEditing({ input, id, history: await repo.listMailingsForContact(id) }); }} />
        )}
        {tab === "print" && (
          <PrintView contacts={contacts} mailings={mailings} sender={sender} settings={settings}
            onMarkPrinted={async (ids) => {
              const now = new Date().toISOString().slice(0, 16).replace("T", " ");
              for (const id of ids) { const m = mailings.get(id); if (m) await repo.saveMailing({ ...m, printedAt: now }); }
              setMailings(await repo.openYear(year));
              flash(`${ids.length}枚を印刷済にしました。`);
            }} />
        )}
        {tab === "import" && (
          <ImportView existing={contacts} onImport={async (list) => {
            const n = await repo.importContacts(list);
            await reload(repo, year);
            setTab("list");
            flash(`${n}件を取り込みました。`);
          }} />
        )}
        {tab === "sender" && (
          <SenderView sender={sender ?? emptySender()} settings={settings} onSave={async (s, p) => {
            await repo.saveSender(s); await repo.saveSettings(p);
            setSender(s); setSettings(p);
            flash("差出人と印刷設定を保存しました。");
          }} />
        )}
        {tab === "data" && (
          <DataView contacts={contacts} mailings={mailings} year={year} flash={flash}
            onBackup={() => repo.exportAll()}
            onRestore={async (b) => {
              await repo.restoreAll(b);
              setSender(await repo.getSender());
              setSettings((await repo.getSettings()) ?? defaultPrintSettings());
              await reload(repo, year);
            }} />
        )}
      </main>
      {editing && (
        <ContactEdit initial={editing.input} id={editing.id} history={editing.history} onClose={() => setEditing(null)}
          onSave={async (c, id) => { await repo.saveContact(c, id); setEditing(null); await reload(repo, year); flash("保存しました。"); }}
          onDelete={async (id) => { await repo.deleteContact(id); setEditing(null); await reload(repo, year); flash("削除しました。"); }} />
      )}
    </div>
  );
}
