import type { MailAmoe } from "./types";
import type { VerifiedPracticeRow } from "./verified-entry";

export interface ContributionFacts {
  donationPath: boolean;
  noContributionRequired: boolean;
  mailIn: boolean;
  entryLimit: string | null;
  postmarkBy: string | null;
  receivedBy: string | null;
}

const DATE = "(\\d{1,2}/\\d{1,2}/\\d{2,4}|[A-Z][a-z]+\\s+\\d{1,2},\\s+\\d{4}|\\d{4}-\\d{2}-\\d{2})";

/** Facts the page or a search snippet actually states. A date here is not an end date. */
export function readContributionFacts(text: string): ContributionFacts {
  const donationPath = /\b(?:contributions?\s+or\s+gifts|membership\s+dues|donat(?:e|es|ed|ing|ion|ions)|contributions?)\b/i.test(text);
  const noContributionRequired = /no contribution(?:\s+\w+){0,8}\s+required/i.test(text);
  const mailIn = /mail-?in|alternate method of entry|\bAMOE\b/i.test(text);
  const limit = /(?:(?:ten|\d+)\s*(?:\[\d+\]|\(\d+\))?\s+entries(?:\s+\w+){0,6}\s+per\s+day|limit(?:\s+of)?\s+(?:ten|\d+)\s*(?:\[\d+\]|\(\d+\))?\s+entries(?:\s+\w+){0,6}\s+per\s+day)/i.exec(text);
  const post = new RegExp(`postmarked(?:\\s+by)?\\s+${DATE}`, "i").exec(text);
  const received = new RegExp(`received(?:\\s+by)?\\s+${DATE}`, "i").exec(text);
  return {
    donationPath,
    noContributionRequired,
    mailIn,
    entryLimit: limit ? limit[0].replace(/\s+/g, " ").trim() : null,
    postmarkBy: post?.[1] ?? null,
    receivedBy: received?.[1] ?? null,
  };
}

export function contributionNote(facts: ContributionFacts, fromSnippet: boolean): string {
  const parts: string[] = [];
  if (facts.donationPath) parts.push("Donation path");
  if (facts.noContributionRequired) parts.push("No contribution required");
  if (facts.mailIn) {
    const when = [facts.postmarkBy ? `postmarked by ${facts.postmarkBy}` : "", facts.receivedBy ? `received by ${facts.receivedBy}` : ""].filter(Boolean).join(" and ");
    parts.push(when ? `Free mail-in (${when})` : "Free mail-in");
  }
  if (facts.entryLimit) parts.push(`Entry limit: ${facts.entryLimit}`);
  if (parts.length === 0) return "";
  const sentence = `${parts.join(". ")}.`;
  return fromSnippet ? `${sentence} From search snippet.` : sentence;
}

/** Adds stated contribution, mail-in, and limit facts. A snippet never supplies an end date. */
export function applyStatedEntryFacts<T extends VerifiedPracticeRow>(row: T, text: string, fromSnippet: boolean): T {
  const facts = readContributionFacts(text);
  const note = contributionNote(facts, fromSnippet);
  if (!note) return fromSnippet ? { ...row, endIso: null } : row;
  const mail: MailAmoe | null = facts.mailIn
    ? {
        addressLines: row.mailAmoe?.addressLines ?? [],
        cardSize: row.mailAmoe?.cardSize ?? null,
        postmarkBy: facts.postmarkBy ?? row.mailAmoe?.postmarkBy ?? null,
        receivedBy: facts.receivedBy ?? row.mailAmoe?.receivedBy ?? null,
        entryLimit: facts.entryLimit ?? row.mailAmoe?.entryLimit ?? null,
      }
    : row.mailAmoe;
  return {
    ...row,
    endIso: fromSnippet ? null : row.endIso,
    needsChecking: fromSnippet ? (row.needsChecking?.length ? row.needsChecking : ["endDate"]) : row.needsChecking,
    rulesNote: fromSnippet ? `${note} ${row.rulesNote}`.trim() : `${note} ${row.rulesNote}`.trim(),
    entryLimit: facts.entryLimit ?? row.entryLimit,
    freeMethodLabel: facts.noContributionRequired ? "No contribution required" : row.freeMethodLabel,
    mailIn: facts.mailIn || row.mailIn,
    mailAmoe: mail,
  };
}
