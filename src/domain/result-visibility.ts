/** Page-verified ended contests and state exclusions stay out of the default list. A snippet date does not. */
export function hiddenFromDefaultResults(item: { placement?: string; rulesNote?: string; needsChecking?: readonly string[] | null; sponsorPageBlocked?: boolean }): boolean {
  if (/^Not open in /i.test(item.rulesNote ?? "")) return true;
  if (/from search snippet/i.test(item.rulesNote ?? "")) return false;
  if (item.sponsorPageBlocked) return false;
  if (item.needsChecking && item.needsChecking.length > 0) return false;
  return /This contest has ended/i.test(item.rulesNote ?? "");
}
