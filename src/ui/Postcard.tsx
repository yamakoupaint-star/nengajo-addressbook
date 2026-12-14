import type { CSSProperties } from "react";
import type { Contact, PrintSettings, Sender } from "../core/types";
import { digitsToKanji, splitAddressLines, toVerticalAddress } from "../core/address";

/**
 * はがき（100×148mm）の宛名面。位置はすべて mm。
 * 郵便番号枠の位置は日本郵便の仕様（上端から12mm・右端から8mm）に合わせ、
 * 枠の大きさと差出人側の枠は一般的なはがきの寸法を使う。実物で印刷して補正値で微調整する。
 */
const ZIP_X = [44.7, 51.5, 58.3, 65.8, 72.6, 79.4, 86.2];
const ZIP_Y = 12, ZIP_W = 5.7, ZIP_H = 8;
const SZIP_X = [5.7, 9.7, 13.7, 18.4, 22.4, 26.4, 30.4];
const SZIP_Y = 128.5, SZIP_W = 4, SZIP_H = 6.5;

interface Props {
  contact: Contact;
  sender: Sender | null;
  settings: PrintSettings;
  /** true なら画面用に郵便番号枠とはがきの輪郭を描く（印刷時は描かない）。 */
  guides: boolean;
}

const mm = (v: number) => `${v}mm`;

function Column({ x, y, size, maxLen, children, style }: { x: number; y: number; size: number; maxLen?: number; children: React.ReactNode; style?: CSSProperties }) {
  return (
    <div className="pc-col" style={{ right: mm(100 - x - size / 2), top: mm(y), fontSize: mm(size), maxHeight: maxLen ? mm(maxLen) : undefined, ...style }}>
      {children}
    </div>
  );
}

/** 文字数が多いときは枠に収まるよう文字を小さくする。 */
function fit(text: string, base: number, length: number, min = 2.6): number {
  const n = [...text].length || 1;
  return Math.max(min, Math.min(base, length / n));
}

function ZipDigits({ zip, xs, y, w, h, size, guides }: { zip: string; xs: number[]; y: number; w: number; h: number; size: number; guides: boolean }) {
  const digits = zip.length === 7 ? [...zip] : [];
  return (
    <>
      {xs.map((x, i) => (
        <div key={i} className={guides ? "pc-zipbox guide" : "pc-zipbox"} style={{ left: mm(x), top: mm(y), width: mm(w), height: mm(h), fontSize: mm(size) }}>
          {digits[i] ?? ""}
        </div>
      ))}
    </>
  );
}

export function Postcard({ contact: c, sender, settings, guides }: Props) {
  const office = c.sendTo === "office";
  const zip = office ? c.officeZip : c.homeZip;
  const [rawAddr1, rawAddr2] = splitAddressLines(office ? c.officeAddress1 : c.homeAddress1, office ? c.officeAddress2 : c.homeAddress2);
  const addr1 = toVerticalAddress(rawAddr1, settings.numberStyle);
  const addr2 = digitsToKanji(rawAddr2);

  // 氏名の列：姓の枠・名の枠・敬称を揃え、連名は名の位置を主の名に合わせる。
  // 会社・団体（名が空）は、名前と連名（部署・施設名など）をそれぞれ上から書く。
  const joints = c.joints.filter((j) => j.print);
  const isOrg = c.firstName === "";
  const lastLen = [...c.lastName].length;
  const firstLen = Math.max([...c.firstName].length, ...joints.map((j) => [...j.firstName].length), 1);
  const slots = isOrg
    ? Math.max(lastLen, ...joints.map((j) => [...j.firstName].length)) + 2
    : lastLen + 1 + firstLen + 1 + 1; // 姓・空き・名・空き・敬称
  const nameTop = office ? 36 : 30;
  const nameSize = fit("x".repeat(slots), 9, 148 - nameTop - 22, 5);
  const nameCols = isOrg
    ? [{ last: c.lastName, first: "", hon: c.honorific }, ...joints.map((j) => ({ last: j.firstName, first: "", hon: j.honorific }))]
    : [{ last: c.lastName, first: c.firstName, hon: c.honorific }, ...joints.map((j) => ({ last: "", first: j.firstName, hon: j.honorific }))];
  const lastSlot = (s: string) => (isOrg ? [...s].length + 1 : lastLen + 1);
  const firstSlot = isOrg ? 0 : firstLen + 1;
  const colGap = nameSize * 1.25;
  const nameX = 50 + ((nameCols.length - 1) * colGap) / 2;

  const addrSize1 = fit(addr1, 5, 148 - 26 - 30);
  const addrSize2 = fit(addr2, 4.4, 148 - 40 - 30);
  const companyText = office ? c.company : "";
  const deptText = office ? [c.department, c.title].filter(Boolean).join("　") : "";

  const font = `"${settings.font}", "Yu Mincho", "YuMincho", "游明朝", "Hiragino Mincho ProN", "Noto Serif JP", serif`;

  return (
    <div className={guides ? "postcard guide" : "postcard"} style={{ fontFamily: font }}>
      <div className="pc-inner" style={{ transform: `translate(${mm(settings.offsetXmm)}, ${mm(settings.offsetYmm)})` }}>
        <ZipDigits zip={zip} xs={ZIP_X} y={ZIP_Y} w={ZIP_W} h={ZIP_H} size={5} guides={guides} />
        <Column x={89} y={26} size={addrSize1}>{addr1}</Column>
        {addr2 && <Column x={89 - addrSize1 - 1.5} y={40} size={addrSize2}>{addr2}</Column>}
        {companyText && <Column x={nameX + nameSize + 7} y={30} size={fit(companyText, 5, 80)}>{companyText}</Column>}
        {deptText && <Column x={nameX + nameSize + 1.5} y={32} size={fit(deptText, 4, 70)}>{deptText}</Column>}
        {nameCols.map((n, i) => (
          <Column key={i} x={nameX - i * colGap} y={nameTop} size={nameSize}>
            <span className="slot" style={{ inlineSize: `${lastSlot(n.last)}em` }}>{n.last}</span>
            {firstSlot > 0 && <span className="slot" style={{ inlineSize: `${firstSlot}em` }}>{n.first}</span>}
            <span>{n.hon}</span>
          </Column>
        ))}
        {sender && (
          <>
            {(() => {
              const [a1, a2] = splitAddressLines(sender.address1, sender.address2);
              const v1 = toVerticalAddress(a1, settings.numberStyle);
              return (
                <>
                  <Column x={27} y={78} size={fit(v1, 3.2, 46)}>{v1}</Column>
                  {a2 && <Column x={23} y={84} size={fit(a2, 3, 40)}>{digitsToKanji(a2)}</Column>}
                </>
              );
            })()}
            <Column x={17} y={82} size={fit(sender.company, 4.2, 44)}>{sender.company}</Column>
            <Column x={11} y={86} size={fit(sender.representativeTitle + "　" + sender.representativeName, 3.8, 40)}>
              {sender.representativeTitle}{sender.representativeTitle && "　"}{sender.representativeName}
            </Column>
            <ZipDigits zip={sender.zip} xs={SZIP_X} y={SZIP_Y} w={SZIP_W} h={SZIP_H} size={3.6} guides={guides} />
          </>
        )}
      </div>
    </div>
  );
}
