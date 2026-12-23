export interface ClosingTime {
  /** The clock time the page wrote, such as "11:59 PM". Null when none was stated. */
  time: string | null;
  /** The zone abbreviation or name the page wrote, such as "ET". Null when none was stated. */
  zone: string | null;
}

const TIME = /\b(\d{1,2}:\d{2}\s*(?:a\.?m\.?|p\.?m\.?)|\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?))\b/i;
const ZONE = /\b(ET|CT|MT|PT|EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC|GMT|Eastern(?:\s+Time)?|Central(?:\s+Time)?|Mountain(?:\s+Time)?|Pacific(?:\s+Time)?)\b/;

/**
 * Closing time and zone only when the text states them next to an end or close cue.
 * A missing time or zone stays null. Nothing is filled in.
 */
export function parseClosingTime(text: string): ClosingTime {
  const cue = /\b(?:ends|ending|closes|closing|deadline|close)\b/i.exec(text);
  if (!cue || cue.index === undefined) return { time: null, zone: null };
  const window = text.slice(cue.index, cue.index + 80);
  const time = TIME.exec(window)?.[1]?.replace(/\s+/g, " ").trim() ?? null;
  const zone = ZONE.exec(window)?.[1] ?? null;
  if (!time && !zone) return { time: null, zone: null };
  return { time, zone };
}

/** Row text. Omits any part the page did not state. */
export function closingTimeLabel(closing: ClosingTime): string | null {
  if (closing.time && closing.zone) return `Closes ${closing.time} ${closing.zone}`;
  if (closing.time) return `Closes ${closing.time}`;
  if (closing.zone) return `Closes ${closing.zone}`;
  return null;
}
