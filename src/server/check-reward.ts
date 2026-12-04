import { randomBytes } from "node:crypto";
import { capDay } from "@/domain/usage";
import { sha256Hex } from "@/domain/sha256";
import {
  CHECKS_PER_BONUS,
  CONFIRM_FACTS,
  CONFIRM_THANKS,
  FACT_PROMPT,
  MAX_EARNED_PER_DAY,
  NEW_ID_MS,
  WRONG_LIMIT,
  type ConfirmFact,
  cleanFacts,
  earnedBudget,
  extractConfirmFacts,
  normalizeFact,
  sameFacts,
} from "@/domain/check-reward";
import { dataDirectory, openDocumentStore, readFsDocument, writeFsDocument, type DocumentStore } from "./document-store";
import { coveredSearchesOn, grantEarnedSearches, revokeEarnedSearches } from "./donation-store";

const KEY = "check-rewards";

interface Submission {
  userId: string;
  ipHash: string;
  day: string;
  at: string;
  facts: Partial<Record<ConfirmFact, string>>;
  credited: boolean;
}

interface ContestRewards {
  submissions: Submission[];
  agreed?: Partial<Record<ConfirmFact, string>>;
}

interface UserReward {
  firstSeenAt: string;
  confirmed: number;
  earnedToday: number;
  earnedDay: string;
  wrong: number;
  blocked: boolean;
  pending: number;
}

interface RewardDoc {
  salt: string;
  earnedToday: number;
  earnedDay: string;
  contests: Record<string, ContestRewards>;
  users: Record<string, UserReward>;
}

const ipEarn = new Map<string, { day: string; count: number }>();

function emptyDoc(): RewardDoc {
  return { salt: randomBytes(16).toString("hex"), earnedToday: 0, earnedDay: "", contests: {}, users: {} };
}

async function readDoc(store?: DocumentStore): Promise<RewardDoc> {
  const raw = store ? await store.read(KEY) : process.env.PRIZE_SCOUT_STORE === "d1" ? await (await openDocumentStore()).read(KEY) : readFsDocument(dataDirectory(), KEY);
  if (!raw) return emptyDoc();
  try {
    const parsed = JSON.parse(raw) as RewardDoc;
    return { ...emptyDoc(), ...parsed, contests: parsed.contests ?? {}, users: parsed.users ?? {} };
  } catch {
    return emptyDoc();
  }
}

async function writeDoc(doc: RewardDoc, store?: DocumentStore): Promise<void> {
  const body = JSON.stringify(doc);
  if (store) {
    await store.write(KEY, body);
    return;
  }
  if (process.env.PRIZE_SCOUT_STORE === "d1") {
    await (await openDocumentStore()).write(KEY, body);
    return;
  }
  writeFsDocument(dataDirectory(), KEY, body);
}

function userOf(doc: RewardDoc, userId: string, now: Date): UserReward {
  const existing = doc.users[userId];
  if (existing) return existing;
  const created: UserReward = { firstSeenAt: now.toISOString(), confirmed: 0, earnedToday: 0, earnedDay: "", wrong: 0, blocked: false, pending: 0 };
  doc.users[userId] = created;
  return created;
}

function rollUser(user: UserReward, day: string): void {
  if (user.earnedDay === day) return;
  user.earnedDay = day;
  user.earnedToday = 0;
}

function rollGlobal(doc: RewardDoc, day: string): void {
  if (doc.earnedDay === day) return;
  doc.earnedDay = day;
  doc.earnedToday = 0;
}

function ipCount(hash: string, day: string): number {
  const row = ipEarn.get(hash);
  if (!row || row.day !== day) return 0;
  return row.count;
}

function noteIp(hash: string, day: string): void {
  ipEarn.set(hash, { day, count: ipCount(hash, day) + 1 });
}

export function confirmFieldsFor(html: string, url: string, endIso: string | null, listingGroup: string, now = new Date()) {
  if (listingGroup === "verified") return null;
  const extracted = html ? extractConfirmFacts(html, url, now) : {};
  const missing = CONFIRM_FACTS.filter((fact) => fact === "endDate" ? !endIso : true);
  return { url, missing, extracted, prompts: FACT_PROMPT };
}

export function resetCheckRewardMemory(): void {
  ipEarn.clear();
}

function pageAgrees(extracted: Partial<Record<ConfirmFact, string>>, submitted: Partial<Record<ConfirmFact, string>>): boolean {
  const keys = CONFIRM_FACTS.filter((fact) => submitted[fact]);
  if (keys.length === 0) return false;
  return keys.every((fact) => extracted[fact] && normalizeFact(extracted[fact] ?? "") === normalizeFact(submitted[fact] ?? ""));
}

export interface ConfirmResult {
  ok: true;
  message: string;
  pending: boolean;
  credited: boolean;
  earned: number;
  fields: Array<{ fact: ConfirmFact; label: string; value: string }>;
}

/** Stores a confirmation. Credit waits for a second browser on a different address, or for the page read to agree. */
export async function submitConfirmedFacts(input: {
  userId: string;
  ip: string;
  url: string;
  html?: string;
  facts?: Partial<Record<ConfirmFact, string>>;
  now?: Date;
  store?: DocumentStore;
}): Promise<ConfirmResult> {
  const now = input.now ?? new Date();
  const day = capDay(now);
  const extracted = input.html ? extractConfirmFacts(input.html, input.url, now) : {};
  const typed = cleanFacts(input.facts);
  const facts = { ...extracted, ...typed };
  const fields = CONFIRM_FACTS.map((fact) => ({ fact, label: FACT_PROMPT[fact], value: facts[fact] ?? "" }));
  if (Object.keys(typed).length === 0 && Object.keys(extracted).length === 0) {
    return { ok: true, message: "Type the facts you can read on the page, then press Confirm.", pending: true, credited: false, earned: 0, fields };
  }
  const doc = await readDoc(input.store);
  rollGlobal(doc, day);
  const user = userOf(doc, input.userId, now);
  rollUser(user, day);
  const ipHash = sha256Hex(`${doc.salt}\n${day}\n${input.ip}`);
  const contest = doc.contests[input.url] ?? { submissions: [] };
  const submission: Submission = { userId: input.userId, ipHash, day, at: now.toISOString(), facts, credited: false };
  const other = contest.submissions.find((item) => item.userId !== input.userId && item.day === day && item.ipHash !== ipHash && sameFacts(item.facts, facts));
  const agrees = pageAgrees(extracted, facts);
  const oldEnough = now.getTime() - Date.parse(user.firstSeenAt) >= NEW_ID_MS;
  let credited = false;
  if ((other || agrees) && !user.blocked && oldEnough) {
    const covered = await coveredSearchesOn(day);
    const room = earnedBudget(covered);
    const userRoom = user.earnedToday < MAX_EARNED_PER_DAY;
    const addressRoom = ipCount(ipHash, day) < MAX_EARNED_PER_DAY;
    const budgetRoom = doc.earnedToday < room;
    submission.credited = true;
    if (other && !other.credited) other.credited = true;
    user.confirmed += 1;
    if (other) {
      const witness = userOf(doc, other.userId, now);
      witness.confirmed += 1;
      witness.pending = Math.max(0, witness.pending - 1);
    }
    if (user.confirmed % CHECKS_PER_BONUS === 0 && userRoom && addressRoom && budgetRoom) {
      await grantEarnedSearches(input.userId, 1, now);
      user.earnedToday += 1;
      doc.earnedToday += 1;
      noteIp(ipHash, day);
      credited = true;
    }
    if (other && other.userId) {
      const witness = doc.users[other.userId];
      if (witness && witness.confirmed % CHECKS_PER_BONUS === 0 && witness.earnedToday < MAX_EARNED_PER_DAY && doc.earnedToday < room) {
        await grantEarnedSearches(other.userId, 1, now);
        witness.earnedToday += 1;
        doc.earnedToday += 1;
      }
    }
    for (const prior of contest.submissions) {
      if (!prior.credited || prior.userId === input.userId) continue;
      if (sameFacts(prior.facts, facts)) continue;
      prior.credited = false;
      const author = doc.users[prior.userId];
      if (!author) continue;
      author.confirmed = Math.max(0, author.confirmed - 1);
      author.wrong += 1;
      if (author.wrong >= WRONG_LIMIT) author.blocked = true;
      await revokeEarnedSearches(prior.userId, 1, now);
    }
  } else {
    user.pending += 1;
  }
  contest.submissions.push(submission);
  const latest = [...contest.submissions].reverse().find((item) => item.credited);
  contest.agreed = latest ? latest.facts : undefined;
  doc.contests[input.url] = contest;
  await writeDoc(doc, input.store);
  return {
    ok: true,
    message: credited ? "Confirmed. That check counted toward a bonus search." : CONFIRM_THANKS,
    pending: !submission.credited,
    credited,
    earned: user.earnedToday,
    fields,
  };
}

export async function agreedContestFacts(store?: DocumentStore): Promise<Record<string, Partial<Record<ConfirmFact, string>>>> {
  const doc = await readDoc(store);
  const agreed: Record<string, Partial<Record<ConfirmFact, string>>> = {};
  for (const [url, contest] of Object.entries(doc.contests)) {
    if (contest.agreed && Object.keys(contest.agreed).length > 0) agreed[url] = contest.agreed;
  }
  return agreed;
}

export async function rewardSummary(userId: string, store?: DocumentStore): Promise<{ earned: number; pending: number }> {
  const doc = await readDoc(store);
  const user = doc.users[userId];
  if (!user) return { earned: 0, pending: 0 };
  const bonuses = Math.floor(user.confirmed / CHECKS_PER_BONUS);
  return { earned: bonuses, pending: user.pending };
}

export async function scrubCheckRewards(userId: string, store?: DocumentStore): Promise<void> {
  const doc = await readDoc(store);
  delete doc.users[userId];
  for (const contest of Object.values(doc.contests)) {
    contest.submissions = contest.submissions.filter((item) => item.userId !== userId);
  }
  await writeDoc(doc, store);
}
