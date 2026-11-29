import { resetAddonChecksForTests } from "./addon-pairing";
import { forgetBrowserPairing } from "./browser-pairing";
import { openDocumentStore, type DocumentStore } from "./document-store";
import { scrubCheckRewards } from "./check-reward";
import { unlinkBrowserDonations } from "./donation-store";
import { OWNER_BROWSER_ID, legacyDocKey, userDocKey, type UserDocKind } from "./user-scope";

const KINDS: UserDocKind[] = ["checks", "pairing", "usage", "saved", "entries", "profile", "cache", "bonus"];

/** The Mac owner copy is the operator's real data, so the typed word is required. */
export function deletionConfirmOk(userId: string, confirm: unknown): boolean {
  if (userId === OWNER_BROWSER_ID) return confirm === "DELETE";
  return confirm === "delete";
}

function keysFor(userId: string): string[] {
  const keys = KINDS.map((kind) => userDocKey(userId, kind));
  if (userId === OWNER_BROWSER_ID) {
    for (const kind of KINDS) {
      const legacy = legacyDocKey(kind);
      if (legacy) keys.push(legacy);
    }
  }
  return [...new Set(keys)];
}

/** Removes this browser's documents in the file store or D1. Donation amounts stay, unlinked. */
export async function deleteBrowserData(userId: string, store?: DocumentStore): Promise<string[]> {
  const target = store ?? (await openDocumentStore());
  const removed: string[] = [];
  for (const key of keysFor(userId)) {
    if ((await target.read(key)) !== null) removed.push(key);
    await target.remove(key);
  }
  const indexRaw = await target.read("pairing-index");
  if (indexRaw) {
    try {
      const parsed = JSON.parse(indexRaw) as Record<string, string>;
      let changed = false;
      for (const [hash, id] of Object.entries(parsed)) {
        if (id === userId) {
          delete parsed[hash];
          changed = true;
        }
      }
      if (changed) await target.write("pairing-index", JSON.stringify(parsed));
    } catch {
      /* An unreadable index is left in place. This browser's own pairing document is already gone. */
    }
  }
  await unlinkBrowserDonations(userId, target);
  await scrubCheckRewards(userId, target);
  forgetBrowserPairing(userId);
  if (userId === OWNER_BROWSER_ID) resetAddonChecksForTests();
  return removed;
}
