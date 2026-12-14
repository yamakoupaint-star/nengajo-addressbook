import { isTauri } from "./repo";

/** テキストファイルを保存する。アプリ版は保存先を選ぶ画面を出し、ブラウザ版はダウンロードする。保存したら true。 */
export async function saveTextFile(defaultName: string, text: string, filterName: string, ext: string): Promise<boolean> {
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    const path = await save({ defaultPath: defaultName, filters: [{ name: filterName, extensions: [ext] }] });
    if (!path) return false;
    await writeTextFile(path, text);
    return true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "application/octet-stream" }));
  const a = document.createElement("a");
  a.href = url; a.download = defaultName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
