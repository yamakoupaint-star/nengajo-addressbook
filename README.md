# 年賀状住所録（試作版）

会社で使う年賀状専用の住所録アプリです。Windows PC 1台で動かします。

- 筆ぐるめの住所録（Jアドレス形式 .jad、またはCSV）を取り込む
- 年度ごとに「送付予定・投函・受信・喪中」をチェックで記録する
- はがき（100×148mm）に縦書きで宛名と差出人を印刷する

データは `nengajo.db`（SQLite）1ファイルに保存されます。場所は
`%APPDATA%\jp.local.nengajo\` です。このファイルをコピーすればバックアップになります。

## Windows でビルドする手順

1. 必要なもの（初回のみ）
   - [Node.js](https://nodejs.org/) 20 以降
   - [Rust](https://www.rust-lang.org/tools/install)（rustup でインストール）
   - Visual Studio Build Tools の「C++ によるデスクトップ開発」
   - 詳しくは [Tauri の前提条件](https://tauri.app/start/prerequisites/) を参照
2. このフォルダでコマンドプロンプトを開き、次を実行
   ```
   npm install
   npm run zipdata        … 郵便番号データを日本郵便のサイトから取得（初回と、データを更新したいとき）
   npm run tauri dev      … 開発用に起動
   npm run tauri build    … インストーラーを作成
   ```
3. インストーラーは `src-tauri\target\release\bundle\nsis\` にできます。

## 郵便番号データ

「住所を自動入力」は、日本郵便が公開している郵便番号データ（UTF-8版 `utf_ken_all.zip`）を
アプリに同梱して使います。ネットにつながっていなくても動きます。

- `npm run zipdata` で日本郵便のサイトから取得して `public/zipdata/` に書き出します。
- 手元にダウンロード済みの zip（または csv）を使う場合は `npm run zipdata -- utf_ken_all.zip` とします。
- 大口事業所の個別番号は含まれません（その場合は住所を手で入力します）。
- データは毎月更新されます。年に一度、年賀状の前に作り直せば十分です。

## 画面だけを確認する（ブラウザ）

```
npm install
npm run dev
```

ブラウザで http://localhost:1420 を開きます。この場合データはブラウザ内にだけ保存されます。

## テスト

```
npm test
```

## 構成

| 場所 | 内容 |
| --- | --- |
| `src/core/` | 筆ぐるめCSVの読み込み、漢数字変換、年度の送付予定などの処理（テスト付き） |
| `src/data/` | 保存先（アプリ版は SQLite、ブラウザ確認用は localStorage） |
| `src/ui/` | 画面（一覧・編集・取り込み・差出人設定・宛名印刷） |
| `src-tauri/` | Windows アプリ本体の設定 |

## データ管理

「データ管理」タブから次のことができます。

- CSV書き出し（Excelで開けるBOM付きUTF-8、年度の送付・受信の状況つき）
- バックアップの保存（全データを1つの .json ファイルに）
- バックアップからの復元（いまのデータはすべて置き換わります）

## 注意

- 郵便番号枠の位置は一般的なはがきの寸法で置いています。実物のはがきに試し刷りして補正値で合わせてください。
- Windows の実機ではまだ動作確認をしていません。
