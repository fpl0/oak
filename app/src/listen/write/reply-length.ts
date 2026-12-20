export { MAX_PHRASE as MAX_REPLY, phrasePeriod as replyPeriod } from "../../lib/phrase-period.ts";

export function barCount(bars: number) {
  return bars === 1 ? "1 bar" : `${bars} bars`;
}
