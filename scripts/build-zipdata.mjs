// 郵便番号データ（日本郵便 utf_ken_all.zip）から public/zipdata/*.json を作る。
// 使い方:
//   npm run zipdata                     … 日本郵便のサイトからダウンロードして作る
//   npm run zipdata -- path/to/utf_ken_all.zip（または .csv） … 手元のファイルから作る
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { parseKenAll, chunkByPrefix } from "../src/core/zipdata.ts";

const URL = "https://www.post.japanpost.jp/service/search/zipcode/download/utf/zip/utf_ken_all.zip";
const arg = process.argv[2];
let bytes;
if (arg) bytes = new Uint8Array(readFileSync(arg));
else {
  console.log(`ダウンロード中: ${URL}`);
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`ダウンロードに失敗しました (${res.status})`);
  bytes = new Uint8Array(await res.arrayBuffer());
}
let text;
if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
  const files = unzipSync(bytes);
  const name = Object.keys(files).find((n) => n.toLowerCase().endsWith(".csv"));
  if (!name) throw new Error("zip の中に CSV がありません");
  text = strFromU8(files[name]);
} else text = new TextDecoder("utf-8").decode(bytes);

const map = parseKenAll(text);
const out = "public/zipdata";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const [k, obj] of chunkByPrefix(map)) writeFileSync(`${out}/${k}.json`, JSON.stringify(obj));
writeFileSync(`${out}/index.json`, JSON.stringify({ count: map.size, createdAt: new Date().toISOString() }));
console.log(`${map.size} 件の郵便番号を ${out} に書き出しました。`);
