import type { Mailing } from "./types";

export function emptyMailing(contactId: number, year: number): Mailing {
  return { contactId, year, planned: false, printedAt: null, sentAt: null, receivedAt: null, mourning: false, note: "" };
}

/**
 * 新しい年度の送付予定を前年の結果から作る。
 * 前年に「出した」か「届いた」相手を送付予定にし、前年に喪中だった相手も今年は送付予定に戻す。
 */
export function planFromPreviousYear(activeIds: number[], prev: Map<number, Mailing>, year: number): Mailing[] {
  return activeIds.map((id) => {
    const p = prev.get(id);
    const m = emptyMailing(id, year);
    m.planned = !!p && (p.sentAt !== null || p.receivedAt !== null || p.planned || p.mourning);
    return m;
  });
}

/** 届いたのに出していない相手（返信が必要な相手）。 */
export function needsReply(m: Mailing): boolean {
  return m.receivedAt !== null && m.sentAt === null && !m.mourning;
}
