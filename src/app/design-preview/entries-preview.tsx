"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePracticeOptional } from "@/components/practice-provider";
import { useScout } from "@/components/scout-provider";
import { cautionForUrl } from "@/config/watched-sources";
import { prefillBookmarklet, prefillClipboard, SAMPLE_PREFILL_CARD } from "@/domain/prefill";
import { formatObservedEnd, parseDueDate } from "@/domain/dates";
import { STATE_TAX_SLOTS } from "@/domain/us-states";
import { Button } from "@/components/ui/button";
import { isDailyClock } from "@/domain/entry-clock";
import { PERSONAL_EMAIL_WARNING, taggedEmail } from "@/domain/entry-email";
import { ASSUMED_NOTICE_DAYS, entryLogRecord, prepareContestHandoff, type EntryLogRecord, type PreparedContestHandoff } from "@/domain/entry-log";
import { entryTaxLine } from "@/domain/entry-tax";
import type { CalendarContest } from "@/domain/calendar-ics";
import { AddToCalendarButton, ExportAllCalendarButton } from "@/components/calendar-actions";
const EMPTY_HOME_GROUPS: PracticeSearchGroup[] = [];

function prizeYearOf(end: string | undefined): number | null {
  const match = /^(\d{4})-\d{2}-\d{2}$/.exec(end ?? "");
  return match ? Number(match[1]) : null;
}

function calendarFromSample(item: EntrySample): CalendarContest {
  return {
    uid: item.id,
    title: item.title,
    url: item.url,
    endDate: /^\d{4}-\d{2}-\d{2}$/.test(item.end) ? item.end : null,
    endTime: null,
    timeZone: item.rulesTimeZone?.iana ?? null,
    entryClock: item.entryClock ?? "unstated",
    enteredAt: null,
  };
}
import { applyLiveFilters, LIVE_SOURCES, OPEN_LIVE_FILTERS, type LiveFilterState } from "@/domain/live-filters";
import { checkFactLabels, COST_CHECK_HOWTO } from "@/config/results-view";
import { bucketRows } from "@/config/results-view";
import { hiddenFromDefaultResults } from "@/domain/result-visibility";
import { mainListRank } from "@/domain/result-placement";
import { closingTimeLabel } from "@/domain/closing-time";
import { dueUnentered, openQueue, popupNotice, OPEN_UNENTERED_CAP } from "@/domain/daily-queue";
import { sponsor1099Flag } from "@/config/prize-reporting";
import { CAP_RESET, PAUSE_LINE } from "@/domain/usage";
import { FIXTURE_NO_NOTICE, FIXTURE_STATED_RULES, isViralSweepHost, savedRulesFromText, VIRALSWEEP_IP_WARNING } from "@/domain/rules-quotes";
import { DonationMeter } from "@/components/donation-meter";
import { mailCardLayoutFixture } from "@/domain/rules-facts";
import type { VerifiedPracticeRow } from "@/domain/verified-entry";
import { MailInPrintCard } from "@/components/mail-card";
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Dialog, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import {
  AFFORD_HEADING,
  AFFORD_LINK,
  compareExamples,
  ENTRY_SAMPLES,
  EXAMPLE_OPTIONS,
  filterPracticeRows,
  matchesEntryMethod,
  enterCaption,
  enterMode,
  blocksPrefill,
  PAID_DONATION_NOTE,
  fetchedPageLabel,
  applyAddonOverlay,
  sampleFromSearchListing,
  rowsForQueryBundles,
  comparePracticeOrder,
  matchesFrequency,
  SEARCHING_LABEL,
  SEARCH_FAILED,
  type PracticeSearchGroup,
  type FrequencyFilter,
  rulesReading,
  PAID_CAPTION,
  PRACTICE_REGIONS,
  SHOW_PRACTICE_REGION,
  currentEntrySide,
  presentEntry,
  DONE_CAPTION,
  waitingCaption,
  entryAction,
  illustrativeTax,
  parseBudget,
  PROVISIONAL_NOTE,
  SAMPLE_AS_OF,
  SEARCH_DISCLAIMER,
  TAX_SCENARIO,
  type CompareMode,
  type EntrySample,
  type MethodFilter,
  type PracticeScope,
  type RankedOption,
} from "./entries-sample";
import type { Source } from "@/domain/types";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const HOVER_MS = 1000;
const ROW_GRID = "sm:grid-cols-[2.25rem_7.5rem_minmax(0,1fr)_23.75rem_8.5rem]";

function endLines(isoDate: string, live = false): string[] {
  const column = formatObservedEnd(parseDueDate(isoDate), live ? new Date() : SAMPLE_AS_OF);
  return column.relativeLine ? [column.dateLine, column.relativeLine] : [column.dateLine];
}

function TipLine({ tip }: { tip: { url: string; searchesPerDollar: number } | null }) {
  if (!tip) return null;
  return (
    <p className="mt-10 text-center text-xs text-[#70757a]" data-tip-footer="yes">
      $1 keeps {tip.searchesPerDollar} searches running ·{" "}
      <a href={tip.url} className="underline" target="_blank" rel="noreferrer">
        Tip on Ko-fi
      </a>
    </p>
  );
}

function money(amount: number): string {
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function EntriesPreview({ onBack, scope, front = false }: { onBack?: () => void; scope?: PracticeScope; front?: boolean }) {
  const practice = usePracticeOptional();
  const profile = useScout().profile;
  const profileState = profile.state;
  const router = useRouter();
  const frontPrepared = useRef(false);
  const [localFreeUsed, setLocalFreeUsed] = useState<string[]>([]);
  const [localMethod, setLocalMethod] = useState<MethodFilter>("all");
  const tab = scope && practice ? practice.tabFilters[scope] : null;
  const method = tab ? tab.method : practice ? practice.entriesMethod : localMethod;
  const setMethod = (next: MethodFilter) => {
    if (scope && practice) practice.setTabFilter(scope, { method: next });
    else if (practice) practice.setEntriesMethod(next);
    else setLocalMethod(next);
  };
  const [notice, setNotice] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [slide, setSlide] = useState<number | null>(null);
  const [affordFocus, setAffordFocus] = useState(false);
  const [stateChoice, setStateChoice] = useState("sample");
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareMode, setCompareMode] = useState<CompareMode>("lowest");
  const [budgetRaw, setBudgetRaw] = useState("");
  const [mailId, setMailId] = useState<string | null>(null);
  const [prefillTarget, setPrefillTarget] = useState<EntrySample | null>(null);
  const [emailChoice, setEmailChoice] = useState<"dedicated" | "fortress" | "personal">("dedicated");
  const [plusRejected, setPlusRejected] = useState(false);
  const [aliasDraft, setAliasDraft] = useState("");
  const [localLogs, setLocalLogs] = useState<EntryLogRecord[]>([]);
  const [localHandoffs, setLocalHandoffs] = useState<PreparedContestHandoff[]>([]);
  const bookmarkletRef = useRef<HTMLAnchorElement>(null);
  const [liveRows, setLiveRows] = useState<EntrySample[]>([]);
  const [liveFilters, setLiveFilters] = useState<LiveFilterState>(OPEN_LIVE_FILTERS);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [allowance, setAllowance] = useState<AllowanceView | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchPaused, setSearchPaused] = useState(false);
  const [pauseLine, setPauseLine] = useState(PAUSE_LINE);
  const [donationHref, setDonationHref] = useState("");
  const [meter, setMeter] = useState<{ coveredUsd: number; budgetUsd: number; bonus: number; claimCode: string; donationUrl: string | null } | null>(null);
  const [tip, setTip] = useState<{ url: string; searchesPerDollar: number } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [addonChecks, setAddonChecks] = useState<Record<string, { checkedByYou?: boolean; listingGroup?: string; rulesNote?: string; addonVersion?: string; endIso?: string | null; openRulesUrl?: string | null }>>({});

  const freeUsedIds = practice?.freeUsedIds ?? localFreeUsed;
  const samples = scope ? [] : ENTRY_SAMPLES.map((item) => presentEntry(item, freeUsedIds));
  const verifiedRows = scope === "home" ? liveRows.map((item) => {
    const next = presentEntry(item, freeUsedIds);
    return applyAddonOverlay(next, addonChecks[next.url]);
  }) : [];
  const filteredLive = applyLiveFilters(
    verifiedRows.map((item) => ({ ...item, mailIn: item.mailIn === true || Boolean(item.mailAmoe), daily: isDailyClock(item.entryClock), instantWin: item.instantWin === true })),
    liveFilters,
    new Date(),
  );
  const homeShown = [...filteredLive.shown.filter((item) => matchesFrequency(item, tab?.frequency ?? "all"))].sort((a, b) => comparePracticeOrder(a, b, tab?.order ?? "newest"));
  const homeListed = homeShown.filter((item) => !hiddenFromDefaultResults(item));
  const homeOpen = homeListed.filter((item) => item.placement !== "related");
  const openPool = verifiedRows.filter((item) => !hiddenFromDefaultResults(item) && item.placement !== "related");
  const homeHidden = Math.max(0, openPool.length - homeOpen.length);
  const savedRows = (practice?.savedRows ?? []).map((item) => presentEntry(item, freeUsedIds));
  const enteredBase = (practice?.enteredRows ?? []).map((item) => ({ ...presentEntry(item, freeUsedIds), tracked: true }));
  const sponsorPrizes = enteredBase.map((item) => ({ sponsor: item.url, arvUsd: item.arvUsd ?? null, paymentYear: prizeYearOf(item.end) }));
  const enteredRows = enteredBase.map((item) => ({ ...item, sponsor1099: sponsor1099Flag(sponsorPrizes, item.url, prizeYearOf(item.end)) }));
  const dueRows = scope === "entries" && practice ? dueUnentered(practice.enteredRows, practice.enteredAt, new Date()) : [];
  const [queueNotice, setQueueNotice] = useState("");
  const catalog = scope === "saved" ? savedRows : scope === "entries" ? enteredRows : scope === "home" ? verifiedRows : samples;
    const visible = tab && scope && practice
    ? filterPracticeRows(catalog, { scope, savedIds: catalog.map((item) => item.id), query: tab.query, sources: tab.sources, method: tab.method, frequency: tab.frequency, order: tab.order, region: tab.region })
    : catalog.filter((item) => matchesEntryMethod(item, method) && (scope !== "entries" || item.tracked !== false));
  const otherRows = visible;
  const open = catalog.find((item) => item.id === openId) ?? null;
  const mail = catalog.find((item) => item.id === mailId) ?? null;

  const fixtureSeeded = useRef(false);
  useEffect(() => {
    if (fixtureSeeded.current || !practice) return;
    const fixture = new URLSearchParams(window.location.search).get("fixture");
    if (fixture === "cap") {
      fixtureSeeded.current = true;
      setAllowance({ text: "8 searches left", tip: "8 free today", out: false, donationUrl: null });
      return;
    }
    if (fixture !== "rules" || scope !== "entries") return;
    fixtureSeeded.current = true;
    const readAt = "2026-12-07T17:00:00.000Z";
    const base = ENTRY_SAMPLES[0];
    const stated = savedRulesFromText(FIXTURE_STATED_RULES, readAt, "https://rules.example/fixture-rules");
    const missing = savedRulesFromText(FIXTURE_NO_NOTICE, readAt, "https://rules.example/fixture-no-notice");
    const row = (id: string, title: string, url: string, rulesUrl: string, savedRules: typeof stated): EntrySample => ({
      ...base,
      id,
      title,
      url,
      rulesUrl,
      savedRules,
      tracked: true,
      liveVerified: false,
      listingGroup: "verified",
      eligibility: "United States, 18+",
      history: ["Fixture only. Not a submitted contest."],
      prize: "Fixture text. Not a prize.",
    });
    practice.setEnteredRows([
      row("fixture-stated", "Rules fixture — how often, notice, and claim", "https://example.com/fixture-stated", stated.rulesUrl ?? "", stated),
      row("fixture-notice", "Rules fixture — notification not stated", "https://example.com/fixture-notice", missing.rulesUrl ?? "", missing),
      row("fixture-viral", "Fixture hosted on ViralSweep", "https://app.viralsweep.com/sweeps/fixture", "https://app.viralsweep.com/rules/fixture", stated),
    ]);
  }, [practice, scope]);

  useEffect(() => {
    if (!openId || !affordFocus) return;
    const timer = window.setTimeout(() => {
      document.getElementById("afford-panel")?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openId, affordFocus]);

  function paidManual() {
    setNotice("Practice only. Paid filling, checkout, and purchase did not run. The entry count was not changed.");
  }

  function handleEnter(item: EntrySample) {
    const mode = enterMode(item);
    if (mode !== "prefill") {
      window.open(item.url, "_blank", "noopener,noreferrer");
      setNotice(
        blocksPrefill(item)
          ? PAID_DONATION_NOTE
          : mode === "open_only"
            ? "This host does not allow automated access. The page was opened. Nothing was filled or submitted."
            : currentEntrySide(item) === "unknown"
              ? "The official page was opened. Confirm there is no cost before you submit. Nothing was filled or submitted."
              : "The official page was opened. Nothing was filled or submitted.",
      );
      return;
    }
    window.open(item.url, "_blank", "noopener,noreferrer");
    setPrefillTarget(item);
  }

  function toggleSave(item: EntrySample) {
    if (!practice) return;
    const saved = practice.savedRows.some((row) => row.id === item.id);
    practice.setSavedRows((current) => (saved ? current.filter((row) => row.id !== item.id) : [item, ...current.filter((row) => row.id !== item.id)]));
    practice.setChecked((current) => (saved ? current.filter((id) => id !== item.id) : current.includes(item.id) ? current : [...current, item.id]));
    setNotice(saved ? "Removed from Saved. It was not an entry." : "Saved. It is on the Saved tab. Saving is not an entry.");
  }

  function openDetails(id: string, focusAfford = false) {
    setAffordFocus(focusAfford);
    setOpenId(id);
  }

  const homeGroups = useMemo(() => (scope === "home" && practice ? practice.homeGroups : EMPTY_HOME_GROUPS), [scope, practice]);
  const homeLanding = scope === "home" && (front || homeGroups.length === 0);
  const homeResults = scope === "home" && !front && homeGroups.length > 0;

  useEffect(() => {
    if (scope !== "home" || !practice) return;
    if (practice.homeAtFront === homeLanding) return;
    practice.setHomeAtFront(homeLanding);
  }, [scope, homeLanding, practice]);

  useEffect(() => {
    if (!front || !practice) {
      frontPrepared.current = false;
      return;
    }
    if (frontPrepared.current) return;
    frontPrepared.current = true;
    practice.parkHomeSearch();
  }, [front, practice]);
  const listedIds = [...(homeLanding ? [] : homeResults ? [] : visible), ...verifiedRows].map((item) => item.id).join("\n");
  const liveQueryKey = homeGroups.map((group) => `${group.id}\t${group.query}`).join("\n");
  const loadedSearch = useRef(new Map<string, EntrySample[]>());
  const profileStateRef = useRef(profile.state);
  profileStateRef.current = profile.state;
  useEffect(() => {
    if (scope !== "home") return;
    let cancelled = false;
    fetch("/api/tip")
      .then((response) => response.json())
      .then((body: { url?: string | null; searchesPerDollar?: number }) => {
        if (cancelled || !body.url) return;
        setTip({ url: body.url, searchesPerDollar: body.searchesPerDollar ?? 0 });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [scope]);
  async function collectSearch(queries: string[], offset: number): Promise<{ rows: EntrySample[]; paused: boolean; nextOffset: number | null; pauseLine: string; donationUrl: string; error: string; allowance: AllowanceView | null }> {
    const next: EntrySample[] = [];
    let paused = false;
    let more: number | null = null;
    let line = PAUSE_LINE;
    let donation = "";
    let error = "";
    let allowance: AllowanceView | null = null;
    for (const query of queries) {
      try {
        const response = await fetch("/api/search", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query, offset, state: profileStateRef.current }),
        });
        const body = (await response.json()) as { listings?: VerifiedPracticeRow[]; paused?: boolean; nextOffset?: number | null; pauseLine?: string; donationUrl?: string | null; message?: string; allowance?: { text?: string; tip?: string; out?: boolean; donationUrl?: string | null } };
        const nextAllowance = readAllowance(body.allowance);
        if (nextAllowance) allowance = nextAllowance;
        if (!response.ok && !body.paused) {
          error = body.message || SEARCH_FAILED;
          continue;
        }
        if (body.paused) {
          paused = true;
          if (body.pauseLine) line = body.pauseLine;
          if (body.donationUrl) donation = body.donationUrl;
        } else {
          for (const listing of body.listings ?? []) {
            const sample = sampleFromSearchListing(listing);
            if (sample) next.push(sample);
          }
          if (typeof body.nextOffset === "number") more = body.nextOffset;
        }
      } catch {
        error = SEARCH_FAILED;
      }
    }
    return { rows: next, paused, nextOffset: paused ? null : more, pauseLine: line, donationUrl: donation, error, allowance };
  }

  useEffect(() => {
    let stop = false;
    fetch("/api/addon/checks")
      .then((response) => response.json())
        .then((body: { ok?: boolean; checks?: Array<{ url: string; checkedByYou?: boolean; listingGroup?: string; rulesNote?: string; addonVersion?: string; endIso?: string | null; openRulesUrl?: string | null }> }) => {
        if (stop || !body.ok) return;
        const next: Record<string, { checkedByYou?: boolean; listingGroup?: string; rulesNote?: string; addonVersion?: string; endIso?: string | null; openRulesUrl?: string | null }> = {};
        for (const check of body.checks ?? []) next[check.url] = check;
        setAddonChecks(next);
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, [liveRows]);

  useEffect(() => {
    if (scope !== "home") return;
    let cancelled = false;
    fetch("/api/donations")
      .then((response) => response.json())
      .then((body: { ok?: boolean; coveredUsd?: number; budgetUsd?: number; bonus?: number; claimCode?: string; donationUrl?: string | null; allowance?: { text?: string; tip?: string; out?: boolean; donationUrl?: string | null } }) => {
        if (cancelled || !body.ok) return;
        setMeter({
          coveredUsd: body.coveredUsd ?? 0,
          budgetUsd: body.budgetUsd ?? 0,
          bonus: body.bonus ?? 0,
          claimCode: body.claimCode ?? "",
          donationUrl: body.donationUrl ?? null,
        });
        const nextAllowance = readAllowance(body.allowance, body.donationUrl);
        if (nextAllowance) setAllowance(nextAllowance);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [scope, searchPaused]);

  useEffect(() => {
    if (scope !== "home") return;
    let cancelled = false;
    const wanted = new Set(homeGroups.map((group) => group.id));
    for (const id of [...loadedSearch.current.keys()]) {
      if (!wanted.has(id)) loadedSearch.current.delete(id);
    }
    const missing = homeGroups.filter((group) => !loadedSearch.current.has(group.id));
    const publish = () => {
      setLiveRows(rowsForQueryBundles(homeGroups.map((group) => ({ id: group.id, query: group.query, rows: loadedSearch.current.get(group.id) ?? [] }))));
    };
    if (missing.length === 0) {
      setSearching(false);
      publish();
      if (homeGroups.length === 0) {
        setSearchPaused(false);
        setSearchError("");
        setNextOffset(null);
      }
      return;
    }
    setSearching(true);
    setSearchError("");
    (async () => {
      let paused = false;
      let line = PAUSE_LINE;
      let donation = "";
      let more: number | null = null;
      let error = "";
      let nextAllowance: AllowanceView | null = null;
      for (const group of missing) {
        const collected = await collectSearch([group.query], 0);
        if (cancelled) return;
        if (collected.allowance) nextAllowance = collected.allowance;
        if (collected.error) error = collected.error;
        if (collected.paused) {
          paused = true;
          line = collected.pauseLine;
          donation = collected.donationUrl;
          loadedSearch.current.set(group.id, []);
        } else {
          loadedSearch.current.set(group.id, collected.rows);
          if (collected.nextOffset !== null) more = collected.nextOffset;
        }
      }
      if (cancelled) return;
      setSearchPaused(paused);
      setPauseLine(line);
      setDonationHref(donation);
      setNextOffset(more);
      setSearchError(error);
      if (nextAllowance) setAllowance(nextAllowance);
      setSearching(false);
      publish();
    })();
    return () => {
      cancelled = true;
    };
  }, [scope, liveQueryKey, homeGroups]);
  useEffect(() => {
    if (!openId) return;
    if (!listedIds.split("\n").includes(openId)) setOpenId(null);
  }, [openId, listedIds]);
  const entryBase = emailChoice === "dedicated" ? profile.dedicatedEmail || (scope ? "" : SAMPLE_PREFILL_CARD.email) : aliasDraft.trim();
  const entryEmail = taggedEmail(entryBase, prefillTarget?.title || "sponsor", plusRejected);
  const prefillCard = scope
    ? { name: "", email: entryEmail.email, phone: "", address: "", city: "", state: profile.state || "", zip: "", dob: "" }
    : { ...SAMPLE_PREFILL_CARD, email: entryEmail.email };
  const bookmarklet = prefillBookmarklet(prefillCard);
  useEffect(() => {
    bookmarkletRef.current?.setAttribute("href", bookmarklet);
  }, [bookmarklet, prefillTarget]);

  if (homeLanding && practice) {
    return (
      <main className="px-4" data-practice-home="initial">
        <form
          className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[584px] flex-col items-center justify-center"
          onSubmit={(event) => {
            event.preventDefault();
            const typed = new FormData(event.currentTarget).get("query");
            const query = typeof typed === "string" ? typed : practice.homeDraft;
            if (!practice.commitHomeSearch(query)) {
              setNotice("A blank search is not run.");
              return;
            }
            if (front) router.replace("/practice");
          }}
        >
          <h1 className="mb-8 cursor-default text-center text-[56px] font-normal tracking-tight text-[#202124]">Prize Scout</h1>
          <div className="relative w-full">
            <Input
              name="query"
              value={practice.homeDraft}
              onChange={(event) => practice.setHomeDraft(event.target.value)}
              placeholder="I want to win…"
              aria-label="I want to win…"
              className="h-12 w-full rounded-full border-[#dfe1e5] bg-white px-5 pr-36 text-base shadow-[0_1px_6px_rgba(32,33,36,0.16)] placeholder:text-[#9aa0a6] md:text-base"
            />
            <SearchAllowanceMark allowance={allowance} />
          </div>
          <p data-search-disclaimer className="mt-3 text-center text-xs leading-5 text-[#70757a]">
            {SEARCH_DISCLAIMER}
          </p>
          <Button type="submit" variant="ghost" className="mt-5 h-9 rounded-md px-4 text-sm font-normal text-[#3c4043]">
            Search
          </Button>
          <TipLine tip={tip} />
          {notice === "A blank search is not run." ? (
            <p className="mt-2 text-center text-sm text-[#3c4043]" role="status">
              {notice}
            </p>
          ) : null}
        </form>
      </main>
    );
  }

  const keptLogs = practice?.entryLogs ?? localLogs;
  const keptHandoffs = practice?.preparedHandoffs ?? localHandoffs;

  return (
    <div data-entries-preview="sample" data-practice-home={homeResults ? "results" : undefined} data-entry-logs={keptLogs.length} data-prepared-handoffs={keptHandoffs.length}>
      {scope ? null : (
        <p className="bg-[#fef7e0] px-4 py-3 text-sm font-medium text-[#202124]">
          DESIGN PREVIEW — sample Entries. Not your Entries tab. Not live results. Nothing here is a discovered contest, a genuine entry, or a submission.
        </p>
      )}
      {homeResults && practice && tab ? (
        <form
          className="border-b border-[#ebebeb] px-4 pt-20 pb-4"
          onSubmit={(event) => {
            event.preventDefault();
            const typed = new FormData(event.currentTarget).get("query");
            const query = typeof typed === "string" ? typed : practice.homeDraft;
            if (!practice.commitHomeSearch(query)) setNotice("A blank search is not run.");
          }}
        >
          <div className="mx-auto flex max-w-5xl flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Input
                  name="query"
                  value={practice.homeDraft}
                  onChange={(event) => practice.setHomeDraft(event.target.value)}
                  placeholder="I want to win…"
                  aria-label="I want to win…"
                  className="h-10 w-full rounded-full border-[#dfe1e5] bg-white px-4 pr-36 text-sm shadow-none placeholder:text-[#9aa0a6] md:text-sm"
                />
                <SearchAllowanceMark allowance={allowance} />
              </div>
              <Button type="submit" className="h-10 rounded-full px-5" disabled={searching}>
                Search
              </Button>
              <Button type="button" variant="outline" className="h-10 rounded-full px-5" disabled={searching} onClick={() => practice.addHomeSearch()}>
                Add search
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-10 rounded-full px-5"
                disabled={searching}
                onClick={() => {
                  loadedSearch.current.clear();
                  setLiveRows([]);
                  setSearchError("");
                  setSearchPaused(false);
                  practice.clearHomeSearch();
                }}
              >
                Clear
              </Button>
            </div>
          <p data-search-disclaimer className="mx-auto mt-2 max-w-5xl text-xs leading-5 text-[#70757a]">
            {SEARCH_DISCLAIMER}
          </p>
          <div className="mx-auto max-w-5xl">
            <HomeSearchControls
              sources={liveFilters.sources}
              onSources={(next) => {
                practice.setTabFilter("home", { sources: next });
                setLiveFilters((current) => ({ ...current, sources: next }));
              }}
              sort={tab.order}
              onSort={(order) => practice.setTabFilter("home", { order })}
              show={{ freeOnly: liveFilters.freeOnly, eligibility: liveFilters.eligibility, instantWin: liveFilters.instantWin, mailIn: liveFilters.mailIn, verifiedOnly }}
              onShow={(patch) => {
                if (patch.verifiedOnly !== undefined) setVerifiedOnly(patch.verifiedOnly);
                const rest = { ...patch };
                delete rest.verifiedOnly;
                if (Object.keys(rest).length > 0) setLiveFilters((current) => ({ ...current, ...rest }));
              }}
              entry={tab.frequency ?? "all"}
              onEntry={(frequency) => {
                practice.setTabFilter("home", { frequency });
                setLiveFilters((current) => ({ ...current, daily: frequency === "daily" }));
              }}
              queries={homeGroups}
              onRemove={(id) => practice.removeHomeSearch(id)}
              hidden={homeHidden}
              onClearFilters={() => {
                setVerifiedOnly(false);
                practice.setTabFilter("home", { frequency: "all", sources: [...LIVE_SOURCES] });
                setLiveFilters(OPEN_LIVE_FILTERS);
              }}
            />
          </div>
        </form>
      ) : (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-3xl font-normal text-[#202124]">{scope === "saved" ? "Saved" : "Entries"}</h1>
          <div className="flex flex-wrap items-center gap-2">
            {scope === "saved" || scope === "entries" ? <ExportAllCalendarButton items={visible.map(calendarFromSample)} /> : null}
            {scope === "entries" && practice ? (
              <Button
                type="button"
                variant="outline"
                className="rounded-full"
                data-open-unentered="yes"
                onClick={() => {
                  const batch = openQueue(dueRows, OPEN_UNENTERED_CAP);
                  let opened = 0;
                  let blocked = 0;
                  for (const row of batch) {
                    const tab = window.open(row.url, "_blank", "noopener,noreferrer");
                    if (tab) opened += 1;
                    else blocked += 1;
                  }
                  setQueueNotice(popupNotice(opened, blocked, dueRows.length, OPEN_UNENTERED_CAP));
                }}
              >
                Open unentered ({dueRows.length})
              </Button>
            ) : null}
            {scope === "saved" && practice ? (
              <Button type="button" variant="outline" className="rounded-full" onClick={() => setConfirmRemove(true)}>
                Remove all
              </Button>
            ) : null}
          </div>
        </div>
      )}
      {homeResults || !notice ? null : (
        <p className="mt-4 text-sm text-[#3c4043]" role="status">
          {notice}
        </p>
      )}
      {tab && scope && practice && !homeResults && scope !== "saved" && scope !== "entries" ? (
        <PracticeToolbar
          tab={tab}
          onChange={(patch) => practice.setTabFilter(scope, patch)}
          queryPlaceholder="Search sample entries…"
        />
      ) : null}
      {homeResults || scope === "saved" || scope === "entries" ? null : <div className="mt-2"><MethodPills method={method} setMethod={setMethod} /></div>}

      {(scope === "saved" || scope === "entries") && tab && practice ? (
        <div className="mt-4">
          <HomeSearchControls
            sources={tab.sources}
            onSources={(next) => practice.setTabFilter(scope, { sources: next })}
            sort={tab.order}
            onSort={(order) => practice.setTabFilter(scope, { order })}
            show={{ freeOnly: liveFilters.freeOnly, eligibility: liveFilters.eligibility, instantWin: liveFilters.instantWin, mailIn: liveFilters.mailIn, verifiedOnly }}
            onShow={(patch) => {
              if (patch.verifiedOnly !== undefined) setVerifiedOnly(patch.verifiedOnly);
              const rest = { ...patch };
              delete rest.verifiedOnly;
              if (Object.keys(rest).length > 0) setLiveFilters((current) => ({ ...current, ...rest }));
            }}
            entry={tab.frequency ?? "all"}
            onEntry={(frequency) => practice.setTabFilter(scope, { frequency })}
            queries={[]}
            onRemove={() => undefined}
            hidden={Math.max(0, catalog.length - visible.length)}
            onClearFilters={() => {
              setVerifiedOnly(false);
              practice.setTabFilter(scope, { frequency: "all", sources: ["web", "x", "facebook", "instagram"], query: "" });
              setLiveFilters(OPEN_LIVE_FILTERS);
            }}
          />
          <p className="mt-4 text-sm text-[#3c4043]" data-result-count="yes">
            {visible.length === catalog.length ? resultCount(catalog.length) : `${visible.length} of ${catalog.length} shown`}
          </p>
          {queueNotice ? <p className="mt-3 text-sm text-[#3c4043]" role="status" data-queue-notice="yes">{queueNotice}</p> : null}
          {scope === "entries" && practice ? (
            <ul className="mt-3 grid gap-2" data-entry-marks="yes">
              {practice.enteredRows.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span>{item.title}</span>
                  <Button type="button" variant="outline" className="h-8 rounded-full" onClick={() => practice.markEntered(item.id)}>Mark entered</Button>
                  <Button type="button" variant="outline" className="h-8 rounded-full" onClick={() => practice.undoEntered(item.id)}>Undo</Button>
                </li>
              ))}
            </ul>
          ) : null}
          {catalog.length === 0 ? (
            <p className="mt-6 text-sm text-[#3c4043]" data-empty-tab="yes">
              {scope === "saved"
                ? "No saved contests. Use the Saved checkbox on a search result. Saving is not an entry."
                : "No entries yet. Use Enter, then confirm that you pressed Submit on the sponsor page. Prize Scout does not submit for you."}
            </p>
          ) : (
            <SearchResultLists
              items={verifiedOnly ? visible.filter((item) => item.listingGroup === "verified") : visible}
              stateChoice={stateChoice}
              saveChecked={(id) => savedRows.some((item) => item.id === id)}
              onSave={(id) => {
                const row = catalog.find((item) => item.id === id);
                if (row) toggleSave(row);
              }}
              onOpen={(id) => openDetails(id)}
              onTaxes={(id) => openDetails(id, true)}
              onEnter={handleEnter}
              onPaid={paidManual}
              onCompare={() => setCompareOpen(true)}
              onMail={(id) => setMailId(id)}
              onZoom={() => setSlide(0)}
              sort={tab.order}
              verifiedOnly={false}
              showRulesQuotes={scope === "entries"}
            />
          )}
        </div>
      ) : null}

      {homeResults ? (
        <div className="mx-auto max-w-5xl px-4 pb-16">
          {notice ? (
            <p className="mt-4 text-sm text-[#3c4043]" role="status">
              {notice}
            </p>
          ) : null}
          {searching ? (
            <p className="mt-4 flex items-center gap-2 text-sm text-[#3c4043]" role="status" aria-live="polite" data-searching="yes">
              <span className="inline-block size-3 animate-spin rounded-full border-2 border-[#dadce0] border-t-[#1a73e8]" aria-hidden="true" />
              {SEARCHING_LABEL}
            </p>
          ) : null}
          {searchError ? (
            <p className="mt-4 text-sm text-[#8a4b08]" role="alert" data-search-error="yes">
              {searchError}
            </p>
          ) : null}
          {searchPaused ? (
            <p className="mt-8 text-sm text-[#3c4043]" data-search-paused="yes">
              {pauseLine}
              {donationHref ? (
                <>
                  {" "}
                  <a href={donationHref} data-donation-link="yes">
                    Support the search budget
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {!searching ? (
            <p className="mt-4 text-sm text-[#3c4043]" data-result-count="yes">
              {homeHidden > 0 ? `${homeOpen.length} of ${homeOpen.length + homeHidden} shown` : resultCount(homeOpen.length)}
            </p>
          ) : null}
          {verifiedRows.length > 0 ? (
            <SearchResultLists
              items={homeListed}
              stateChoice={stateChoice}
              saveChecked={(id) => Boolean(practice?.savedRows.some((row) => row.id === id))}
              onSave={(id) => {
                const row = homeShown.find((item) => item.id === id);
                if (row) toggleSave(row);
              }}
              onOpen={(id) => openDetails(id)}
              onTaxes={(id) => openDetails(id, true)}
              onEnter={handleEnter}
              onPaid={paidManual}
              onCompare={() => setCompareOpen(true)}
              onMail={(id) => setMailId(id)}
              onZoom={() => setSlide(0)}
              sort={tab?.order ?? "newest"}
              verifiedOnly={verifiedOnly}
              rankResults
            />
          ) : null}
          {nextOffset !== null && !searchPaused ? (
            <button
              type="button"
              className="mt-8 h-10 rounded-full border border-[#dadce0] bg-white px-5 text-sm text-[#202124]"
              disabled={loadingMore}
              onClick={async () => {
                const queries = homeGroups.map((group) => group.query);
                if (queries.length === 0) return;
                setLoadingMore(true);
                const collected = await collectSearch(queries, nextOffset);
                setLoadingMore(false);
                setSearchPaused(collected.paused);
                setPauseLine(collected.pauseLine);
                setDonationHref(collected.donationUrl);
                setNextOffset(collected.nextOffset);
                if (collected.allowance) setAllowance(collected.allowance);
                if (collected.error) setSearchError(collected.error);
                if (collected.paused || collected.rows.length === 0) return;
                const last = homeGroups[homeGroups.length - 1];
                if (last) {
                  const prior = loadedSearch.current.get(last.id) ?? [];
                  const seen = new Set(prior.map((item) => item.id));
                  loadedSearch.current.set(last.id, [...prior, ...collected.rows.filter((item) => !seen.has(item.id))]);
                }
                setLiveRows(rowsForQueryBundles(homeGroups.map((group) => ({ id: group.id, query: group.query, rows: loadedSearch.current.get(group.id) ?? [] }))));
              }}
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          ) : null}
          {meter ? <DonationMeter compact coveredUsd={meter.coveredUsd} budgetUsd={meter.budgetUsd} bonus={meter.bonus} claimCode={meter.claimCode} donationUrl={meter.donationUrl} /> : null}
          <TipLine tip={tip} />
        </div>
      ) : null}

      {homeResults || scope === "saved" || scope === "entries" ? null : otherRows.length > 0 ? (
        <section className="mt-8" aria-labelledby="other-heading" data-entries-section="other">
          <h2 id="other-heading" className="text-xl font-normal text-[#202124]">
            Other samples
          </h2>
          <ul className="mt-2">
            {otherRows.map((item) => (
              <li key={item.id}>
                <EntrySampleRow item={item} stateChoice={stateChoice} shared={Boolean(scope)} showCount={scope !== "home" && scope !== "saved"} showCalendar={false} onOpen={() => openDetails(item.id)} onTaxes={() => openDetails(item.id, true)} onEnter={() => handleEnter(item)} onPaid={paidManual} onCompare={() => setCompareOpen(true)} onMail={() => setMailId(item.id)} onZoom={() => setSlide(0)} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {!homeResults && scope !== "saved" && scope !== "entries" && visible.length === 0 ? <p className="mt-6 text-sm text-[#3c4043]">No sample entries match this method.</p> : null}

      {onBack ? (
        <Button type="button" variant="ghost" className="mt-8 text-[#1a73e8]" onClick={onBack}>
          Back to sample results
        </Button>
      ) : null}

      <Dialog open={open !== null} onOpenChange={(next) => { if (!next && slide !== null) return; if (!next) setOpenId(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1, animation: "none" }} aria-describedby={undefined}>
          {open ? (
            <>
              <DialogTitle className="pr-8 text-xl font-normal text-[#1a0dab]">{open.title}</DialogTitle>
              {open.liveVerified ? (
                <DialogDescription className="text-xs leading-5 text-[#70757a]">Facts read from this contest. Missing facts stay not stated. Nothing here is a sample.</DialogDescription>
              ) : (
                <DialogDescription className="text-xs leading-5 text-[#70757a]">Illustration only. Not a discovered contest and not a genuine entry.</DialogDescription>
              )}
              {open.liveVerified ? (
                open.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={open.imageUrl} alt="" className="max-h-64 w-full rounded-md object-contain" data-detail-image="yes" />
                ) : (
                  <p className="rounded-md bg-[#f1f3f4] px-3 py-6 text-center text-sm text-[#70757a]" data-detail-image="empty">No image from this page.</p>
                )
              ) : (
                <IllustrationGallery onOpen={setSlide} />
              )}
              <section>
                <h3 className="text-base font-medium text-[#202124]">The prize</h3>
                <p className="mt-1 text-sm leading-6">{open.prize}</p>
                <p className="mt-2">Prize value: {open.priceLabel ?? "Not stated"}</p>
              </section>
              {cautionForUrl(open.url, profileState) ? (
                <p data-source-caution className="text-sm leading-6 text-[#3c4043]">
                  {cautionForUrl(open.url, profileState)}
                </p>
              ) : null}
              <section data-rules-reading="yes" data-eligibility-panel="yes">
                <h3 className="text-base font-medium text-[#202124]">Rules reading</h3>
                <dl className="mt-1 grid gap-1 text-sm leading-6">
                  {rulesReading(open).map((line) => (
                    <div key={line.label}>
                      <dt className="inline font-medium">{line.label}: </dt>
                      <dd className="inline">{line.value}</dd>
                    </div>
                  ))}
                </dl>
                {isViralSweepHost(open.url) || isViralSweepHost(open.rulesUrl) ? (
                  <p data-viralsweep-warning="yes" className="mt-2 text-sm leading-6 text-[#8a4b08]">{VIRALSWEEP_IP_WARNING}</p>
                ) : null}
              </section>
              <details>
                <summary className="cursor-pointer text-sm font-medium text-[#202124]">Entry history</summary>
                <ul className="mt-1 list-disc pl-5 text-sm leading-6">
                  {open.history.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </details>
              <p className="text-sm">
                {open.liveVerified ? "Official page: " : "Official sample page: "}
                <a href={open.url} className="text-[#1a0dab] underline decoration-[#1a0dab] underline-offset-2" target="_blank" rel="noreferrer">
                  {open.url}
                </a>
              </p>
              {open.rulesUrl ? (
                <p className="text-sm">
                  Rules:{" "}
                  <a href={open.rulesUrl} className="text-[#1a0dab] underline" target="_blank" rel="noreferrer">{open.rulesUrl}</a>
                </p>
              ) : open.liveVerified ? <p className="text-sm">Rules link: Not stated</p> : null}
              {open.liveVerified ? <p className="text-sm">End date: {open.end || "Not stated"}</p> : <p className="text-xs leading-5 text-[#70757a]">Last checked 01/10/2027. This preview cannot verify that date. No page was checked.</p>}
              {open.liveVerified ? null : <p className="text-xs leading-5 text-[#70757a]">A receipt for your own records is not stored here. A later Profile note could hold one. Nothing is sent on.</p>}
              <div className="flex flex-wrap gap-2 sm:hidden">
                {scope || open.kind === "mixed" ? <OutlineButton onClick={() => { setOpenId(null); setCompareOpen(true); }}>Compare</OutlineButton> : null}
                {open.mailIn || open.kind === "mixed" ? <OutlineButton onClick={() => { setOpenId(null); setMailId(open.id); }}>Mail-in</OutlineButton> : null}
              </div>
              {open.liveVerified ? <LiveAfford item={open} /> : <AffordPanel item={open} stateChoice={stateChoice} onState={setStateChoice} />}
              <Button type="button" variant="outline" className="w-fit rounded-full" onClick={() => setOpenId(null)}>
                Close details
              </Button>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <IllustrationLightbox index={slide} onIndex={setSlide} />

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1, animation: "none" }}>
          <DialogTitle className="pr-8 text-xl font-normal">{scope ? "Compare" : "Compare example options"}</DialogTitle>
          <DialogDescription className="text-sm leading-6 text-[#3c4043]">
            {scope
              ? "Facts extracted for the contests you saved. A missing fact says not stated. This does not estimate odds that the page did not state."
              : "A real comparison runs only when you ask. These are example options with a stated quantity and price, not entries you already own. This preview does not scan a site, check continuously, or estimate odds of winning."}
          </DialogDescription>
          {scope ? null : <div role="group" aria-label="Compare mode" className="flex flex-wrap gap-2">
            {(
              [
                ["lowest", "Lowest cost"],
                ["budget", "Within your budget"],
                ["value", "Best value"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={compareMode === id} className="h-8 rounded-full border border-[#dadce0] px-3 text-sm" style={{ backgroundColor: compareMode === id ? "#e8f0fe" : "#ffffff", color: "#202124" }} onClick={() => setCompareMode(id)}>
                {label}
              </button>
            ))}
          </div>}
          {!scope && compareMode === "budget" ? (
            <>
              <label className="block text-sm text-[#202124]">
                Budget
                <input value={budgetRaw} onChange={(event) => setBudgetRaw(event.target.value)} inputMode="decimal" aria-describedby="sample-budget-help" className="mt-1 block h-9 w-36 rounded-md border border-[#dadce0] px-2" />
              </label>
              <p id="sample-budget-help" className="text-xs leading-5 text-[#70757a]">
                Plain dollars for the all-in total you know. Not connected to a bank.
              </p>
            </>
          ) : null}
          {scope ? <RealCompare rows={savedRows.length > 0 ? savedRows : catalog} /> : <CompareResults mode={compareMode} budgetRaw={budgetRaw} />}
          <Button type="button" variant="outline" className="w-fit rounded-full" onClick={() => setCompareOpen(false)}>
            Close compare
          </Button>
        </DialogContent>
      </Dialog>

      <Dialog open={prefillTarget !== null} onOpenChange={(next) => { if (!next) setPrefillTarget(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1, animation: "none" }} aria-describedby={undefined}>
          <DialogTitle className="pr-8 text-xl font-normal">Filling out your entry…</DialogTitle>
          <DialogDescription className="text-sm leading-6 text-[#3c4043]">
            The sponsor page opens in a new tab. Prize Scout cannot type into that site from here. Drag the bookmarklet onto the sponsor page, or copy the fields and paste them. Then press the sponsor&apos;s Submit button yourself. Prize Scout does not click Submit, solve a captcha, rotate an IP, or follow a social account.
          </DialogDescription>
          <fieldset className="space-y-1 text-sm">
            <legend>Entry email</legend>
            <label className="flex gap-2"><input type="radio" name="entry-email" checked={emailChoice === "dedicated"} onChange={() => setEmailChoice("dedicated")} /> Dedicated contest address</label>
            <label className="flex gap-2"><input type="radio" name="entry-email" checked={emailChoice === "fortress"} onChange={() => setEmailChoice("fortress")} /> Fortress alias</label>
            <label className="flex gap-2"><input type="radio" name="entry-email" checked={emailChoice === "personal"} onChange={() => setEmailChoice("personal")} /> Personal email</label>
            {emailChoice === "personal" ? <p data-personal-email-warning className="text-xs text-[#8a4b08]">{PERSONAL_EMAIL_WARNING}</p> : null}
            {emailChoice !== "dedicated" ? (
              <input aria-label="Alias for this entry" className="h-9 w-full rounded-full border border-[#dadce0] px-3" value={aliasDraft} onChange={(event) => setAliasDraft(event.target.value)} />
            ) : null}
            <label className="flex gap-2 text-xs"><input type="checkbox" checked={plusRejected} onChange={(event) => setPlusRejected(event.target.checked)} /> This form rejects plus addresses</label>
            {entryEmail.note ? <p data-plus-fallback className="text-xs text-[#3c4043]">{entryEmail.note}</p> : null}
            {entryEmail.email ? <p data-tagged-email className="text-xs text-[#3c4043]">This sponsor: {entryEmail.email}</p> : null}
          </fieldset>
          <a
            ref={(node) => {
              bookmarkletRef.current = node;
              if (node) node.setAttribute("href", bookmarklet);
            }}
            data-prefill-bookmarklet
            className="inline-flex h-9 items-center rounded-full border border-[#dadce0] px-3 text-sm text-[#174ea6]"
          >
            Prize Scout prefill
          </a>
          <p className="text-xs leading-5 text-[#70757a]">A bookmarklet fills inputs it can see. It misses closed shadow roots, cross-origin iframes, and captcha widgets. Name, phone, street, and date of birth are not saved in Profile.</p>
          <button
            type="button"
            className="text-sm text-[#174ea6] underline"
            onClick={() => {
              void navigator.clipboard?.writeText(prefillClipboard(prefillCard));
              setNotice("Entry fields copied. Nothing was submitted.");
            }}
          >
            Copy fields
          </button>
          <pre className="overflow-x-auto rounded-md bg-[#f8f9fa] p-3 text-xs">{prefillClipboard(prefillCard)}</pre>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="rounded-full"
              onClick={() => {
                if (!prefillTarget) return;
                if (practice) practice.markFreeUsed(prefillTarget.id);
                else setLocalFreeUsed((current) => (current.includes(prefillTarget.id) ? current : [...current, prefillTarget.id]));
                const contestUrl = prefillTarget.url.startsWith("https://") ? prefillTarget.url : "";
                const saved = entryLogRecord({
                  sponsor: prefillTarget.title,
                  contestUrl,
                  entryDate: new Date().toISOString().slice(0, 10),
                  aliasOrTag: entryEmail.email,
                  rulesUrl: prefillTarget.rulesUrl && prefillTarget.rulesUrl.startsWith("https://") ? prefillTarget.rulesUrl : null,
                  endDate: /^\d{4}-\d{2}-\d{2}$/.test(prefillTarget.end) ? prefillTarget.end : null,
                });
                if (saved.ok) {
                  const handoff = prepareContestHandoff(saved.record, new Date(), prefillTarget.winnerNotice?.days ?? ASSUMED_NOTICE_DAYS);
                  const savedRules = prefillTarget.savedRules ?? savedRulesFromText("", new Date().toISOString(), prefillTarget.rulesUrl ?? null);
                  if (practice) {
                  practice.rememberEntry(saved.record, handoff);
                  practice.setEnteredRows((current) => (current.some((row) => row.id === prefillTarget.id) ? current : [{ ...prefillTarget, tracked: true, savedRules }, ...current]));
                }
                  else {
                    setLocalLogs((current) => [...current, saved.record]);
                    if (handoff) setLocalHandoffs((current) => [...current, handoff]);
                  }
                }
                setNotice(saved.ok
                  ? "Entered. You confirmed the sponsor submit. Prize Scout did not press it."
                  : saved.reason);
                setPrefillTarget(null);
              }}
            >
              I submitted on the sponsor page
            </Button>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setPrefillTarget(null)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent className="sm:max-w-md" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1, animation: "none" }}>
          <DialogTitle className="pr-8 text-xl font-normal">Remove all saved contests?</DialogTitle>
          <DialogDescription className="text-sm leading-6 text-[#3c4043]">
            This clears Saved in this practice. It does not delete a contest from a sponsor.
          </DialogDescription>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              className="rounded-full"
              onClick={() => {
                practice?.setChecked([]);
                practice?.setSavedRows([]);
                setNotice("Saved contests cleared. Nothing was deleted from a sponsor.");
                setConfirmRemove(false);
              }}
            >
              Remove all
            </Button>
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={mail !== null} onOpenChange={(next) => { if (!next) setMailId(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl" style={{ backgroundColor: "#ffffff", color: "#202124", opacity: 1, animation: "none" }}>
          {mail ? (
            <>
              <DialogTitle className="pr-8 text-xl font-normal">Mail-in</DialogTitle>
              <DialogDescription className="text-sm leading-6 text-[#3c4043]">
                Not every giveaway offers mail-in. {mail.liveVerified ? "The address below was read from the fetched rules." : "This sample has no official mailing address. A card is not filled with a made-up address."}
              </DialogDescription>
              <p className="text-sm leading-6">{mail.liveVerified ? "Prize Scout does not print or mail this card." : "This preview does not print a filled card, connect, or prepare an entry."}</p>
              <MailInPrintCard
                addressLines={mail.mailCard?.addressLines ?? null}
                requiredFields={mail.mailCard?.requiredFields ?? []}
                emptyNote="Mailing address was not read from an official rules page."
              />
              {mail.liveVerified ? null : <details className="text-sm leading-6">
                <summary className="cursor-pointer font-medium">Preview the card when rules include an address</summary>
                <p className="mt-2 text-xs leading-5 text-[#3c4043]">Layout preview from rules text stored in this app. Not a sponsor and not a listing. The lines stay blank for you to write at print time.</p>
                <div className="mt-2">
                  <MailInPrintCard addressLines={mailCardLayoutFixture()?.addressLines ?? null} requiredFields={mailCardLayoutFixture()?.requiredFields ?? []} />
                </div>
              </details>}
              <Button type="button" variant="outline" className="w-fit rounded-full" onClick={() => setMailId(null)}>
                Close mail-in
              </Button>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function HomeSearchControls({
  sources,
  onSources,
  sort,
  onSort,
  show,
  onShow,
  entry,
  onEntry,
  queries,
  onRemove,
  hidden,
  onClearFilters,
}: {
  sources: Source[];
  onSources: (next: Source[]) => void;
  sort: "newest" | "oldest" | "ending-soonest" | "ending-latest";
  onSort: (order: "newest" | "oldest" | "ending-soonest" | "ending-latest") => void;
  show: { freeOnly: boolean; eligibility: boolean; instantWin: boolean; mailIn: boolean; verifiedOnly: boolean };
  onShow: (patch: Partial<{ freeOnly: boolean; eligibility: boolean; instantWin: boolean; mailIn: boolean; verifiedOnly: boolean }>) => void;
  entry: FrequencyFilter;
  onEntry: (frequency: FrequencyFilter) => void;
  queries: PracticeSearchGroup[];
  onRemove: (id: string) => void;
  hidden: number;
  onClearFilters: () => void;
}) {
  const sourceChoices = [
    ["web", "Web"],
    ["x", "X"],
    ["facebook", "Facebook"],
    ["instagram", "Instagram"],
  ] as const;
  const showChoices = [
    ["freeOnly", "Free only"],
    ["eligibility", "US eligible"],
    ["instantWin", "Instant win"],
    ["mailIn", "Mail-in"],
    ["verifiedOnly", "Verified only"],
  ] as const;
  function toggleSource(id: Source, checked: boolean) {
    const next = new Set(sources);
    if (checked) next.add(id);
    else next.delete(id);
    onSources(sourceChoices.map(([value]) => value).filter((value) => next.has(value)));
  }
  return (
    <div className="mt-3 text-sm text-[#202124]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Sources">
          <span className="text-[#3c4043]">Sources:</span>
          {sourceChoices.map(([id, label]) => (
            <Label key={id} className="gap-2 font-normal">
              <Checkbox aria-label={label} checked={sources.includes(id)} onCheckedChange={(checked) => toggleSource(id, checked === true)} />
              {label}
            </Label>
          ))}
        </div>
        <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <label className="inline-flex items-center gap-2">
            Sort:
            <select aria-label="Sort" value={sort} onChange={(event) => onSort(event.target.value as typeof sort)} className="h-8 bg-transparent text-sm text-[#202124]">
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="ending-soonest">Ending soonest</option>
              <option value="ending-latest">Ending latest</option>
            </select>
          </label>
          <label className="inline-flex items-center gap-2">
            Entry:
            <select aria-label="Entry" value={entry} onChange={(event) => onEntry(event.target.value as FrequencyFilter)} className="h-8 bg-transparent text-sm text-[#202124]">
              <option value="all">Any</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="once">One-time</option>
              <option value="unknown">Not stated</option>
            </select>
          </label>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-3" role="group" aria-label="Show">
          <span className="text-[#3c4043]">Show:</span>
          {showChoices.map(([id, label]) => (
            <Label key={id} className="gap-2 font-normal">
              <Checkbox aria-label={label} checked={show[id]} onCheckedChange={(checked) => onShow({ [id]: checked === true })} />
              {label}
            </Label>
          ))}
        </div>
      </div>
      {hidden > 0 ? (
        <p className="mt-2 text-sm text-[#3c4043]" data-filters-hidden={hidden}>
          {hidden} hidden by filters{" "}
          <button type="button" className="font-medium text-[#174ea6] underline" onClick={onClearFilters}>
            Clear filters
          </button>
        </p>
      ) : null}
      <p className="mt-3" data-searches="yes" aria-label="Searches">
        <span className="text-[#3c4043]">Searches:</span>{" "}
        {queries.length === 0 ? <span className="text-[#70757a]">None</span> : null}
        {queries.map((group, index) => (
          <span key={group.id}>
            {index > 0 ? <span className="text-[#70757a]"> · </span> : null}
            {group.query}{" "}
            <button type="button" className="text-[#70757a] hover:text-[#202124]" aria-label={`Remove ${group.query}`} onClick={() => onRemove(group.id)}>
              ✕
            </button>
          </span>
        ))}
      </p>
    </div>
  );
}

function MethodPills({ method, setMethod }: { method: MethodFilter; setMethod: (next: MethodFilter) => void }) {
  return (
    <div role="group" aria-label="Entry method" className="mt-4 flex flex-wrap gap-2">
      {(
        [
          ["all", "All"],
          ["free", "Free"],
          ["paid", "Paid"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={method === value}
          className={`h-8 rounded-full border px-3 text-sm ${method === value ? "border-[#202124] bg-[#f1f3f4] font-medium underline decoration-[#202124] underline-offset-4" : "border-[#dadce0] bg-white font-normal"}`}
          onClick={() => setMethod(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function PracticeToolbar({
  tab,
  onChange,
  showQuery = true,
  queryPlaceholder = "I want to win…",
}: {
  tab: { query: string; sources: Source[]; method: MethodFilter; frequency?: "all" | "daily" | "weekly" | "once" | "unknown"; order: "newest" | "oldest" | "ending-soonest" | "ending-latest"; region: string };
  onChange: (patch: Partial<typeof tab>) => void;
  showQuery?: boolean;
  queryPlaceholder?: string;
}) {
  return (
    <div className="mt-4" data-practice-toolbar="yes">
      {showQuery ? (
        <Input
          value={tab.query}
          placeholder={queryPlaceholder}
          aria-label={queryPlaceholder}
          className="h-11 max-w-md rounded-full px-4"
          onChange={(event) => onChange({ query: event.target.value })}
        />
      ) : null}
      <div className="mt-3 flex flex-wrap gap-3 text-sm" role="group" aria-label="Sample sources">
        {(["web", "x", "facebook", "instagram"] as const).map((source) => (
          <Label key={source} className="gap-2 font-normal">
            <Checkbox
              aria-label={source === "web" ? "Web" : source === "x" ? "X" : source === "facebook" ? "Facebook" : "Instagram"}
              checked={tab.sources.includes(source)}
              onCheckedChange={(checked) => {
                const next = new Set(tab.sources);
                if (checked) next.add(source);
                else next.delete(source);
                onChange({ sources: [...next] });
              }}
            />
            {source === "web" ? "Web" : source === "x" ? "X" : source === "facebook" ? "Facebook" : "Instagram"}
          </Label>
        ))}
      </div>
      {SHOW_PRACTICE_REGION ? (
        <label className="mt-3 block text-sm text-[#202124]">
          Region
          <select
            aria-label="Region"
            value={tab.region}
            className="mt-1 block h-9 rounded-md border border-[#dadce0] bg-white px-2"
            onChange={(event) => onChange({ region: event.target.value })}
          >
            {PRACTICE_REGIONS.map((region) => (
              <option key={region.code} value={region.code}>
                {region.label}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs leading-5 text-[#3c4043]">More regions in a later update.</span>
        </label>
      ) : null}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Entry frequency" data-frequency-filter="yes">
        {(
          [
            ["all", "All"],
            ["daily", "Daily"],
            ["weekly", "Weekly"],
            ["once", "One-time"],
            ["unknown", "Unknown"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={(tab.frequency ?? "all") === value}
            className={`h-8 rounded-full border px-3 text-sm ${(tab.frequency ?? "all") === value ? "border-[#202124] bg-[#f1f3f4] font-medium" : "border-[#dadce0] bg-white font-normal"}`}
            onClick={() => onChange({ frequency: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <div role="group" aria-label="Added time" className="flex items-center gap-1">
          <span>Added:</span>
          {(
            [
              ["newest", "Newest"],
              ["oldest", "Oldest"],
            ] as const
          ).map(([value, label]) => (
            <Button key={value} type="button" variant={tab.order === value ? "default" : "ghost"} className="h-7 rounded-full px-2.5 text-sm font-normal" aria-pressed={tab.order === value} onClick={() => onChange({ order: value })}>
              {label}
            </Button>
          ))}
        </div>
        <div role="group" aria-label="Closing time" className="flex items-center gap-1">
          <span>Ends:</span>
          {(
            [
              ["ending-soonest", "Soon"],
              ["ending-latest", "Later"],
            ] as const
          ).map(([value, label]) => (
            <Button key={value} type="button" variant={tab.order === value ? "default" : "ghost"} className="h-7 rounded-full px-2.5 text-sm font-normal" aria-pressed={tab.order === value} onClick={() => onChange({ order: value })}>
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SearchResultLists({
  items,
  stateChoice,
  saveChecked,
  onSave,
  onOpen,
  onTaxes,
  onEnter,
  onPaid,
  onCompare,
  onMail,
  onZoom,
  sort,
  verifiedOnly,
  showRulesQuotes = false,
  rankResults = false,
}: {
  items: EntrySample[];
  stateChoice: string;
  saveChecked: (id: string) => boolean;
  onSave: (id: string) => void;
  onOpen: (id: string) => void;
  onTaxes: (id: string) => void;
  onEnter: (item: EntrySample) => void;
  onPaid: () => void;
  onCompare: () => void;
  onMail: (id: string) => void;
  onZoom: () => void;
  sort: "newest" | "oldest" | "ending-soonest" | "ending-latest";
  verifiedOnly: boolean;
  showRulesQuotes?: boolean;
  rankResults?: boolean;
}) {
  const buckets = bucketRows(items);
  const bySort = (rows: EntrySample[]) => [...rows].sort((a, b) => (rankResults ? mainListRank(a) - mainListRank(b) : 0) || comparePracticeOrder(a, b, sort));
  const primary = verifiedOnly ? bySort(buckets.main) : [...bySort(buckets.main), ...bySort(buckets.needsChecking)];
  const anyVerified = buckets.main.length > 0;
  const row = (item: EntrySample) => (
    <EntrySampleRow
      item={item}
      stateChoice={stateChoice}
      shared
      showCount={false}
      showCalendar={false}
      saveChecked={saveChecked(item.id)}
      onSave={() => onSave(item.id)}
      onOpen={() => onOpen(item.id)}
      onTaxes={() => onTaxes(item.id)}
      onEnter={() => onEnter(item)}
      onPaid={onPaid}
      onCompare={onCompare}
      onMail={() => onMail(item.id)}
      onZoom={onZoom}
      showRulesQuotes={showRulesQuotes}
    />
  );
  return (
    <>
      {anyVerified ? null : <p className="mt-4 text-sm text-[#3c4043]" data-no-verified="yes">No verified giveaways in this search.</p>}
      {primary.length > 0 ? (
        <ul className="mt-4" data-live-results="list">
          {primary.map((item) => (
            <li key={item.id}>{row(item)}</li>
          ))}
        </ul>
      ) : null}
      <ResultGroup title="Paid entries" rows={buckets.paid} open={false} row={row} />
      <ResultGroup title="Related pages" rows={buckets.related} open={false} row={row} />
    </>
  );
}

type AllowanceView = { text: string; tip: string; out: boolean; donationUrl: string | null };

function readAllowance(body: { text?: string; tip?: string; out?: boolean; donationUrl?: string | null } | undefined, fallbackUrl?: string | null): AllowanceView | null {
  if (!body || typeof body.text !== "string") return null;
  return { text: body.text, tip: typeof body.tip === "string" ? body.tip : "", out: body.out === true, donationUrl: body.donationUrl ?? fallbackUrl ?? null };
}

function SearchAllowanceMark({ allowance }: { allowance: AllowanceView | null }) {
  const describedBy = useId();
  const pointer = useRef("mouse");
  const [open, setOpen] = useState(false);
  if (!allowance) return null;
  if (allowance.out) {
    return (
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-[#70757a]" aria-live="polite" data-search-allowance="yes">
        <a className="pointer-events-auto text-[#1a0dab] underline" href={allowance.donationUrl || "#donation-meter"}>
          {allowance.text}
        </a>
      </span>
    );
  }
  const shown = open;
  return (
    <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center" data-search-allowance="yes">
      <span
        className="pointer-events-auto relative flex h-full items-center"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setOpen(false);
        }}
      >
        <button
          type="button"
          className="bg-transparent p-0 text-xs font-normal text-[#70757a]"
          aria-live="polite"
          aria-describedby={shown ? describedBy : undefined}
          onPointerDown={(event) => {
            pointer.current = event.pointerType;
          }}
          onFocus={() => {
            if (pointer.current === "mouse") setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onClick={() => {
            if (pointer.current === "mouse") return;
            setOpen((current) => !current);
          }}
        >
          {allowance.text}
        </button>
        {shown ? (
          <span id={describedBy} role="tooltip" data-allowance-tooltip="yes" className="absolute bottom-full right-0 z-20 mb-2 w-max max-w-xs rounded-md border border-[#dadce0] bg-white px-2 py-1 text-left text-xs text-[#3c4043] shadow-sm">
            {allowance.tip ? <span className="block">{allowance.tip}</span> : null}
            <span className="block" data-cap-reset="yes">{CAP_RESET}</span>
          </span>
        ) : null}
      </span>
    </span>
  );
}

function Hint({ text, children }: { text: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onPointerDown={(event) => { if (event.pointerType !== "mouse") setOpen((current) => !current); }}>
      {children}
      {open ? <span role="tooltip" data-save-tooltip="yes" className="absolute top-full left-0 z-20 mt-1 w-48 rounded-md border border-[#dadce0] bg-white p-2 text-left text-xs leading-5 text-[#3c4043] shadow-sm">{text}</span> : null}
    </span>
  );
}

function CheckTag({ reasons, pageUrl }: { reasons: string[]; pageUrl?: string }) {
  const describedBy = useId();
  const [open, setOpen] = useState(false);
  const shown = open && (reasons.length > 0 || Boolean(pageUrl));
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        data-check-tag="yes"
        className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-xs text-[#92400e]"
        aria-describedby={shown ? describedBy : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
      >
        Check
      </button>
      {shown ? (
        <span id={describedBy} role="tooltip" data-check-tooltip="yes" className="absolute top-full left-0 z-20 mt-1 w-64 rounded-md border border-[#f3e2b3] bg-white p-2 text-left text-xs leading-5 text-[#3c4043] shadow-sm">
          <ul>
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          {pageUrl ? (
            <a className="mt-1 inline-block text-[#1a0dab] underline" href={pageUrl} target="_blank" rel="noreferrer" data-check-extension="yes">
              Check with extension
            </a>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

function ResultGroup({ title, rows, open, row }: { title: string; rows: EntrySample[]; open: boolean; row: (item: EntrySample) => ReactNode }) {
  if (rows.length === 0) return null;
  return (
    <details className="mt-6" open={open} data-result-section={title}>
      <summary className="cursor-pointer text-sm font-medium text-[#202124]">
        {title} ({rows.length})
      </summary>
      <ul className="mt-2">
        {rows.map((item) => (
          <li key={item.id}>{row(item)}</li>
        ))}
      </ul>
    </details>
  );
}


function EntrySampleRow({
  item,
  shared = false,
  showCount = true,
  saveChecked = false,
  onSave,
  onOpen,
  onTaxes,
  onEnter,
  onPaid,
  onCompare,
  onMail,
  onZoom,
  stateChoice,
  showCalendar = false,
  showRulesQuotes = false,
}: {
  item: EntrySample;
  shared?: boolean;
  showCount?: boolean;
  showCalendar?: boolean;
  saveChecked?: boolean;
  stateChoice: string;
  onSave?: () => void;
  onOpen: () => void;
  onTaxes: () => void;
  onEnter: () => void;
  onPaid: () => void;
  onCompare: () => void;
  onMail: () => void;
  onZoom?: () => void;
  showRulesQuotes?: boolean;
}) {
  const dates = endLines(item.end, item.liveVerified === true);
  const hover = useRef<number | null>(null);
  const mounted = useRef(true);
  function clearHover() {
    if (hover.current !== null) {
      window.clearTimeout(hover.current);
      hover.current = null;
    }
  }
  function scheduleHover() {
    clearHover();
    hover.current = window.setTimeout(() => {
      hover.current = null;
      if (mounted.current) onOpen();
    }, HOVER_MS);
  }
  useEffect(() => {
    mounted.current = true;
    window.addEventListener("scroll", clearHover, true);
    window.addEventListener("wheel", clearHover, { capture: true, passive: true });
    return () => {
      mounted.current = false;
      window.removeEventListener("scroll", clearHover, true);
      window.removeEventListener("wheel", clearHover, true);
      clearHover();
    };
  }, []);
  const profileState = useScout().profile.state;
  const caution = cautionForUrl(item.url, profileState) ?? item.caution ?? null;
  const action = entryAction(item);
  const showMail = Boolean(item.mailIn) || item.kind === "mixed";
  const showCompare = shared || !item.liveVerified || item.kind === "mixed";
  const side = currentEntrySide(item);
  const caption = enterCaption(item);
  const tax = entryTaxLine({ arvUsd: item.arvUsd ?? null, arvKind: item.arvKind ?? "unstated", stateChoice, prizeYear: prizeYearOf(item.end) });
  const checkRow = Boolean(item.listingGroup && item.listingGroup !== "verified" && item.listingGroup !== "store");
  const clickHelp = caption.startsWith("Prefill")
    ? "Prefill opens the sponsor page and can fill the free form. You press the sponsor's Submit button. Prize Scout does not submit."
    : caption === "Needs you"
      ? "This entry is not filled. Paid entries and pages without a readable free form stay manual."
      : "This host does not allow automated access. The page opens and nothing is filled.";
  return (
    <article data-entry-id={item.id} className={`grid grid-cols-[2.25rem_7.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-3 border-b border-[#ebebeb] py-4 ${ROW_GRID}`}>
      <div className="flex h-[120px] flex-col items-center justify-center gap-2">
        {onSave ? (
          <Hint text="Saves this contest on the Saved tab. Uncheck to remove it.">
            <Checkbox checked={saveChecked} aria-label={`Save contest ${item.title}`} onCheckedChange={onSave} />
          </Hint>
        ) : null}
      </div>
      <button type="button" className="flex size-[120px] items-center justify-center overflow-hidden bg-[#e8eaed] text-center text-xs text-[#70757a]" aria-label={item.imageUrl ? `Enlarge image for ${item.title}` : item.liveVerified ? `No image for ${item.title}` : `Enlarge illustration for ${item.title}`} onClick={onZoom}>
        {item.imageUrl ? (
          // The fetched page supplied this https image.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt="" className="size-[120px] object-cover" />
        ) : item.liveVerified ? (
          "No image"
        ) : (
          "Illustration"
        )}
      </button>
      <div className="min-w-0">
        <span
          role="button"
          tabIndex={0}
          data-hover-target="title"
          className="m-0 inline cursor-pointer border-0 bg-transparent p-0 text-left text-xl text-[#1a0dab] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1a73e8]"
          style={{ display: "inline", width: "auto", padding: 0 }}
          onMouseEnter={scheduleHover}
          onMouseLeave={clearHover}
          onClick={onOpen}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onOpen();
            }
          }}
        >
          {item.title}
        </span>
        <p className="mt-1 flex flex-wrap gap-1">
          {side === "free" ? <span data-method-badge="free" className="rounded-full bg-[#e6f4ea] px-2 py-0.5 text-xs text-[#137333]">Free</span> : null}
          {side === "paid" ? <span data-method-badge="paid" className="rounded-full bg-[#fff4e5] px-2 py-0.5 text-xs text-[#8a4b08]">Paid</span> : null}
          {side === "unknown" && !/no contribution required/i.test(`${item.freeMethodLabel ?? ""} ${item.rulesNote ?? ""}`) ? <span className="rounded-full bg-[#f1f3f4] px-2 py-0.5 text-xs text-[#3c4043]">Cost not stated</span> : null}
          {/donation path/i.test(item.rulesNote ?? "") ? <span data-donation-path="yes" className="rounded-full bg-[#fff4e5] px-2 py-0.5 text-xs text-[#8a4b08]">Donation path</span> : null}
          {/no contribution required/i.test(`${item.freeMethodLabel ?? ""} ${item.rulesNote ?? ""}`) ? <span className="rounded-full bg-[#e6f4ea] px-2 py-0.5 text-xs text-[#137333]">No contribution required</span> : null}
          {checkRow || side === "unknown" ? <CheckTag reasons={[...checkFactLabels(item.needsChecking), ...(side === "unknown" ? [COST_CHECK_HOWTO] : [])]} pageUrl={side === "unknown" ? item.url : undefined} /> : null}
          {item.ageTag ? <span data-age-tag className="rounded-full bg-[#f1f3f4] px-2 py-0.5 text-xs text-[#3c4043]">{item.ageTag}</span> : null}
          {item.dealerPickup ? <span data-dealer-tag className="rounded-full bg-[#f1f3f4] px-2 py-0.5 text-xs text-[#3c4043]">Dealer pickup</span> : null}
        </p>
        {item.freeMethodLabel ? <p data-free-method className="mt-1 text-xs leading-4 text-[#3c4043]">{item.freeMethodLabel}</p> : null}
        {item.mailAmoe?.postmarkBy || item.mailAmoe?.receivedBy ? (
          <p data-mail-deadlines className="mt-1 text-xs leading-4 text-[#3c4043]">
            Mail-in: {[item.mailAmoe.postmarkBy ? `postmarked by ${item.mailAmoe.postmarkBy}` : "", item.mailAmoe.receivedBy ? `received by ${item.mailAmoe.receivedBy}` : ""].filter(Boolean).join(", ")}
            {/from search snippet/i.test(item.rulesNote ?? "") ? ". From search snippet." : "."}
          </p>
        ) : null}
        {item.entryLimit && !/not stated/i.test(item.entryLimit) ? <p data-entry-limit className="mt-1 text-xs leading-4 text-[#3c4043]">Entry limit: {item.entryLimit}{/from search snippet/i.test(item.rulesNote ?? "") ? ". From search snippet." : ""}</p> : null}
        {caution ? <p data-source-caution className="mt-1 text-xs leading-4 text-[#8a4b08]">{caution}</p> : null}
        {item.cashNotes?.map((note) =>
          note.tone === "positive" ? (
            <p key={note.label} data-cash-note={note.tone} className="mt-1 inline-flex rounded-full bg-[#e6f4ea] px-2 py-0.5 text-xs text-[#137333]">
              {note.label}
            </p>
          ) : (
            <p key={note.label} data-cash-note={note.tone} className="mt-1 text-xs leading-4 text-[#3c4043]">
              {note.label}
            </p>
          ),
        )}
        {checkRow ? null : <p className="mt-1 text-sm leading-5 text-[#3c4043]">{item.status}</p>}
        <a href={item.url} data-result-url={item.url} className="mt-0.5 block truncate text-sm text-[#006621] hover:underline" target="_blank" rel="noreferrer">
          {item.url}
        </a>
        {item.foundVia ? (
          <p data-found-via className="text-xs leading-4 text-[#3c4043]">
            Via {item.foundVia}
          </p>
        ) : null}
        {item.unreadDirectory ? (
          <p data-directory-disclaimer className="mt-1 text-xs leading-4 text-[#3c4043]">
            Prize Scout can&apos;t read this site automatically. Open it to browse.
          </p>
        ) : null}
        <p className="text-xs leading-4 text-[#3c4043]">{fetchedPageLabel(item)}</p>
        <button type="button" className="mt-1 block py-1 text-left text-sm font-medium text-[#174ea6] underline decoration-[#174ea6] underline-offset-2" onClick={onTaxes}>
          {AFFORD_LINK}
        </button>
        <p data-form-1099 className="mt-1 text-xs leading-5 text-[#3c4043]">{tax.reporting}</p>
        {showCalendar ? <AddToCalendarButton item={calendarFromSample(item)} /> : null}
        <div className="mt-1 text-sm leading-5 text-[#202124] sm:hidden">
          {dates.map((line) => (
            <p key={line}>{line}</p>
          ))}
          {closingTimeLabel({ time: item.closingTime ?? null, zone: item.closingZone ?? null }) ? (
            <p data-closing-time="yes">{closingTimeLabel({ time: item.closingTime ?? null, zone: item.closingZone ?? null })}</p>
          ) : null}
        </div>
      </div>
      <div className="col-span-3 flex flex-wrap items-center justify-end gap-3 sm:col-span-1 sm:grid sm:w-[23.75rem] sm:grid-cols-[5.75rem_6.25rem_5.5rem_4.75rem] sm:items-center sm:justify-items-center sm:gap-x-2">
        {showCount ? <CountBlock item={item} /> : <div className="hidden w-[5.75rem] sm:block" aria-hidden="true" />}
        <div className="relative flex flex-col items-center justify-center">
          {action === "tomorrow" ? <p data-entry-pill className="text-center text-xs leading-4 text-[#3c4043]">{waitingCaption(item)}</p> : null}
          {action === "done" ? <p data-entry-pill className="text-center text-xs leading-4 text-[#3c4043]">{DONE_CAPTION}</p> : null}
          {action === "enter" ? (
            <>
              <button type="button" data-entry-pill className="enter-oval focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#1a73e8]" title={side === "unknown" ? "Confirm there is no cost before you submit." : clickHelp} onClick={onEnter}>
                Enter
              </button>
              <p className="mt-1 max-w-[9rem] text-center text-[11px] leading-4 text-[#3c4043] sm:absolute sm:top-full sm:left-1/2 sm:mt-1 sm:w-max sm:max-w-none sm:-translate-x-1/2" title={clickHelp}>
                {side === "unknown" ? "Confirm there is no cost before you submit." : caption}
                <span className="sr-only"> {side === "unknown" ? "Confirm there is no cost before you submit. Prize Scout does not submit." : clickHelp}</span>
              </p>
            </>
          ) : null}
          {action === "paid" ? (
            <>
              <button type="button" data-entry-pill className="inline-flex h-9 items-center gap-1 rounded-full border-2 border-[#8a4b08] bg-[#fff4e5] px-3 text-sm font-medium text-[#8a4b08]" title="Paid does not fill a form, check out, or purchase." onClick={onPaid}>
                <span aria-hidden="true">$</span>
                Paid
              </button>
              <p className="mt-1 text-center text-[11px] leading-4 text-[#8a4b08] sm:absolute sm:top-full sm:left-1/2 sm:mt-1 sm:w-max sm:-translate-x-1/2" title="Paid does not fill a form, check out, or purchase.">
                {PAID_CAPTION}
                <span className="sr-only"> This does not fill a form, check out, or purchase.</span>
              </p>
            </>
          ) : null}
        </div>
        <div className="hidden justify-center sm:flex">
          {showCompare ? <OutlineButton onClick={onCompare}>Compare</OutlineButton> : null}
        </div>
        <div className="hidden justify-center sm:flex">
          {showMail ? <OutlineButton onClick={onMail}>Mail-in</OutlineButton> : null}
        </div>
      </div>
      <div data-entry-date={item.id} className="hidden text-right text-sm leading-5 text-[#202124] sm:block">
        {dates.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {closingTimeLabel({ time: item.closingTime ?? null, zone: item.closingZone ?? null }) ? (
          <p data-closing-time="yes">{closingTimeLabel({ time: item.closingTime ?? null, zone: item.closingZone ?? null })}</p>
        ) : null}
      </div>
      {item.duplicateHint ? <p data-duplicate-hint="yes" className="col-span-full text-xs leading-5 text-[#8a4b08]">{item.duplicateHint}</p> : null}
      {item.sponsor1099 ? <p data-sponsor-1099="yes" className="col-span-full text-xs leading-5 text-[#3c4043]">{item.sponsor1099}</p> : null}
      {tax.short ? (
        <p data-tax-estimate className="col-span-full text-right text-[11px] leading-4 text-[#3c4043]" title={tax.detail}>
          {tax.short}
        </p>
      ) : null}
      {showRulesQuotes && item.savedRules ? (
        <section data-saved-rules="yes" className="col-span-full text-xs leading-5 text-[#3c4043]">
          <p>How often you can enter: {item.savedRules.entryFrequency}</p>
          <p>When and how winners are notified: {item.savedRules.winnerNotice}</p>
          <p>Claim or response deadline: {item.savedRules.claimDeadline}</p>
          <p>Read {item.savedRules.readAt}{item.savedRules.rulesUrl ? ` from ${item.savedRules.rulesUrl}` : ""}</p>
        </section>
      ) : null}
    </article>
  );
}

function CountBlock({ item }: { item: EntrySample }) {
  return (
    <div data-entry-count={item.id} className="w-[5.75rem] shrink-0 rounded-md border border-[#dadce0] px-2 py-1.5 text-center sm:w-full">
      <p className="text-[10px] font-medium tracking-wide text-[#70757a]">Sample record</p>
      <p className="text-[10px] font-medium tracking-wide text-[#70757a]">Entries</p>
      <p className="text-sm text-[#202124]">{item.countText}</p>
      <p className="text-[10px] text-[#3c4043]">{item.countKind === "confirmed" ? "Confirmed" : "Estimated"}</p>
      {item.spend ? (
        <>
          <p className="mt-1 text-[10px] font-medium tracking-wide text-[#70757a]">Sample spend</p>
          <p className="text-sm text-[#202124]">{item.spend}</p>
        </>
      ) : null}
    </div>
  );
}

function OutlineButton({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" className="inline-flex h-8 items-center rounded-full border border-[#dadce0] bg-white px-3 text-sm text-[#202124] hover:bg-[#f8f9fa]" onClick={onClick}>
      {children}
    </button>
  );
}

const SLIDES = [
  { id: "circle", label: "Circle illustration" },
  { id: "square", label: "Square illustration" },
  { id: "triangle", label: "Triangle illustration" },
] as const;

function IllustrationShape({ kind, large = false }: { kind: (typeof SLIDES)[number]["id"]; large?: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className={large ? "h-[min(70vh,32rem)] w-[min(70vh,32rem)]" : "size-12"} aria-hidden="true">
      {kind === "circle" ? <circle cx="60" cy="60" r="36" fill="#7ba3d4" /> : null}
      {kind === "square" ? <rect x="28" y="28" width="64" height="64" fill="#8fbf9f" /> : null}
      {kind === "triangle" ? <polygon points="60,24 100,96 20,96" fill="#d4b483" /> : null}
    </svg>
  );
}

function IllustrationGallery({ onOpen }: { onOpen: (index: number) => void }) {
  return (
    <div>
      <div className="flex gap-2">
        {SLIDES.map((slide, index) => (
          <button key={slide.id} type="button" className="flex size-16 items-center justify-center bg-[#e8eaed]" aria-label={`Enlarge ${slide.label}`} onClick={() => onOpen(index)}>
            <IllustrationShape kind={slide.id} />
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-[#70757a]">Illustration only. Not a prize photo.</p>
    </div>
  );
}

function IllustrationLightbox({ index, onIndex }: { index: number | null; onIndex: (index: number | null) => void }) {
  useEffect(() => {
    if (index === null) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onIndex(null);
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        onIndex(Math.min(SLIDES.length - 1, (index ?? 0) + 1));
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndex(Math.max(0, (index ?? 0) - 1));
      }
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [index, onIndex]);
  const slide = index === null ? null : SLIDES[index];
  return (
    <Dialog open={index !== null} onOpenChange={(next) => { if (!next) onIndex(null); }}>
      <DialogPortal>
        <DialogOverlay data-lightbox="open" className="lightbox-scrim z-[80]" />
        <BaseDialog.Popup
          className="fixed top-1/2 left-1/2 z-[81] flex max-w-[calc(100%-1rem)] -translate-x-1/2 -translate-y-1/2 items-center gap-3 outline-none"
        >
          {slide ? (
            <>
              <DialogTitle className="sr-only">Illustration viewer</DialogTitle>
              <button type="button" className="flex size-11 items-center justify-center rounded-full bg-white text-2xl text-[#202124] disabled:opacity-40" aria-label="Previous image" disabled={index === 0} onClick={() => onIndex((index ?? 0) - 1)}>
                ‹
              </button>
              <div className="text-center">
                <div className="flex items-center justify-center bg-[#e8eaed] p-6">
                  <IllustrationShape kind={slide.id} large />
                </div>
                <p className="mt-3 text-sm text-white" data-lightbox-count>
                  {(index ?? 0) + 1} of {SLIDES.length}
                </p>
                <p className="text-xs text-white/80">Illustration only. Not a prize photo.</p>
              </div>
              <button type="button" className="flex size-11 items-center justify-center rounded-full bg-white text-2xl text-[#202124] disabled:opacity-40" aria-label="Next image" disabled={index === SLIDES.length - 1} onClick={() => onIndex((index ?? 0) + 1)}>
                ›
              </button>
              <button type="button" className="absolute top-4 right-4 rounded-full bg-white px-3 py-1.5 text-sm text-[#202124]" onClick={() => onIndex(null)}>
                Close image
              </button>
            </>
          ) : null}
        </BaseDialog.Popup>
      </DialogPortal>
    </Dialog>
  );
}

function resultCount(total: number): string {
  return total === 1 ? "1 result" : `${total} results`;
}

function stated(value: string | null | undefined): string {
  const text = (value ?? "").trim();
  if (!text || /^not stated/i.test(text)) return "Not stated";
  return text;
}

function LiveAfford({ item }: { item: EntrySample }) {
  const cash = item.cashNotes && item.cashNotes.length > 0 ? item.cashNotes.map((note) => note.label).join("; ") : "";
  const value = item.arvUsd != null ? `$${item.arvUsd.toLocaleString("en-US")} ARV stated on the page` : "";
  const delivery = stated(item.delivery);
  const enough = Boolean(value || cash || (delivery !== "Not stated"));
  return (
    <section id="afford-panel" className="rounded-md border border-[#dadce0] px-3 py-3 text-sm leading-6" data-afford="live">
      <h3 className="text-base font-medium text-[#202124]">{AFFORD_HEADING}</h3>
      {enough ? null : <p className="mt-2">Not enough info. The page did not state a prize value, a cash option, or delivery terms.</p>}
      <p className="mt-2">Prize value: {value || "Not stated"}</p>
      <p>Cash option: {cash || "Not stated"}</p>
      <p>Prize type: {item.dealerPickup ? "Dealer or FFL pickup stated on the page" : "Not stated"}</p>
      <p>Delivery: {delivery}</p>
      <p className="mt-2 text-xs leading-5 text-[#70757a]">General tax guidance, not a rule from this page: a prize can be taxable income. This is not a bill, a filing, or an amount you must pay before delivery.</p>
    </section>
  );
}

function RealCompare({ rows }: { rows: EntrySample[] }) {
  if (rows.length < 2) return <p className="text-sm" data-compare="need-two">Save at least two contests to compare them.</p>;
  const facts: Array<[string, (item: EntrySample) => string]> = [
    ["End date", (item) => stated(item.end)],
    ["ARV", (item) => (item.arvUsd != null ? `$${item.arvUsd.toLocaleString("en-US")}` : "Not stated")],
    ["Entry frequency", (item) => stated(item.entryLimit)],
    ["Eligibility", (item) => stated(item.eligibility)],
    ["Cost", (item) => (currentEntrySide(item) === "unknown" ? "Not stated" : currentEntrySide(item) === "paid" ? "Paid" : "Free")],
    ["Cash option", (item) => (item.cashNotes && item.cashNotes.length > 0 ? item.cashNotes.map((note) => note.label).join("; ") : "Not stated")],
    ["Entry method", (item) => stated(item.freeMethodLabel || (item.mailIn ? "Mail-in" : item.entryLimit))],
    ["Odds", () => "Not stated"],
  ];
  return (
    <div className="overflow-x-auto text-sm" data-compare="live">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr>
            <th className="border-b border-[#dadce0] py-1 pr-3 font-medium">Fact</th>
            {rows.map((item) => (
              <th key={item.id} className="border-b border-[#dadce0] py-1 pr-3 font-medium">{item.title}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {facts.map(([label, read]) => (
            <tr key={label}>
              <th className="py-1 pr-3 font-normal text-[#3c4043]">{label}</th>
              {rows.map((item) => (
                <td key={item.id} className="py-1 pr-3">{read(item)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AffordPanel({ item, stateChoice, onState }: { item: EntrySample; stateChoice: string; onState: (value: string) => void }) {
  const tax = illustrativeTax();
  const named = stateChoice === "sample" ? "" : stateChoice;
  const official = entryTaxLine({ arvUsd: item.arvUsd ?? null, arvKind: item.arvKind ?? "unstated", stateChoice, prizeYear: prizeYearOf(item.end) });
  const sampleState = stateChoice === "sample";
  return (
    <section id="afford-panel" className="rounded-md border border-[#dadce0] px-3 py-3 text-sm leading-6">
      <h3 className="text-base font-medium text-[#202124]">{AFFORD_HEADING}</h3>
      <p className="mt-1 text-xs leading-5 text-[#3c4043]">
        A prize alone cannot determine a personal tax bill. No income, SSN, or ZIP is used. This is not a required payment before delivery.
      </p>
      <p className="mt-2 text-sm text-[#202124]" data-tax-estimate="panel" title={official.detail}>{official.primary}</p>
      <p data-form-1099 className="mt-1 text-sm leading-6 text-[#202124]">{official.reporting}</p>
      <p className="mt-1 text-xs leading-5 text-[#3c4043]">{official.detail}</p>
      <p className="mt-2 text-xs font-medium leading-5 text-[#202124]">
        State data needed before publish. Official rates are empty for all {STATE_TAX_SLOTS.length} slots (50 states and DC). The choices below are sample labels, not a state&apos;s tax.
      </p>
      <label className="mt-3 block text-sm text-[#202124]">
        State
        <select value={stateChoice} onChange={(event) => onState(event.target.value)} className="mt-1 block h-9 rounded-md border border-[#dadce0] bg-white px-2">
          <option value="sample">Sample state</option>
          <option value="California">California</option>
          <option value="New York">New York</option>
          <option value="Texas">Texas</option>
        </select>
      </label>
      {sampleState ? (
        <p className="mt-2 text-sm font-medium text-[#202124]">Sample — not a real estimate</p>
      ) : (
        <p className="mt-2 text-sm">{named}: state not estimated. The 5% line is not {named}&apos;s tax rate.</p>
      )}
      <p className="mt-3 text-sm text-[#80868b]">{item.truckExample ? "Sample illustration kept below, not a bill" : "Separate illustration, not this prize"}</p>
      {!item.truckExample ? <p className="text-xs leading-5 text-[#80868b]">The numbers are the field truck sample, not {item.title.replace(" — illustration only", "")}.</p> : null}
      <div className={`mt-2 border-t border-[#dadce0] pt-2 ${sampleState ? "text-[#80868b]" : "text-[#3c4043]"}`} data-sample-estimate={sampleState ? "muted" : "named"}>
        <AmountLine label="Field truck, sample prize" amount={money(TAX_SCENARIO.truck)} muted={sampleState} />
        <AmountLine label="Additional cash" amount={money(TAX_SCENARIO.cash)} muted={sampleState} />
        <AmountLine label="Combined taxable prize value" amount={money(tax.combined)} rule muted={sampleState} />
        <AmountLine label="Federal illustration, 25%" amount={money(tax.federalPart)} muted={sampleState} />
        <AmountLine label="State illustration, 5%" amount={money(tax.statePart)} muted={sampleState} />
        <p className="py-1 text-xs leading-5 text-[#80868b]">Those two lines are parts of the same sample illustration, not a second tax.</p>
        <AmountLine label="Estimated taxes at 30%" amount={money(tax.taxOnCombined)} rule muted={sampleState} />
        <AmountLine label="Cash award, applied once" amount={`−${money(TAX_SCENARIO.cash)}`} muted={sampleState} />
        <AmountLine label="Estimated additional cash needed" amount={money(tax.afterSubtractingCash)} rule muted={sampleState} />
      </div>
      <p className="mt-2 text-xs leading-5 text-[#80868b]">Sample — not a real estimate. Estimated additional cash needed is not an exact amount owed.</p>
      <p className="mt-2">
        <span className="font-medium">Delivery: </span>
        {item.delivery}
      </p>
    </section>
  );
}

function AmountLine({ label, amount, strong = false, rule = false, muted = false }: { label: string; amount: string; strong?: boolean; rule?: boolean; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-0.5 ${rule ? "mt-1 border-t border-[#dadce0] pt-1" : ""} ${muted ? "text-[#80868b]" : ""} ${!muted && strong ? "font-medium" : ""}`}>
      <span>{label}</span>
      <span className="shrink-0 text-right tabular-nums">{amount}</span>
    </div>
  );
}

function CompareResults({ mode, budgetRaw }: { mode: CompareMode; budgetRaw: string }) {
  const view = compareExamples(mode, mode === "budget" ? parseBudget(budgetRaw) : null, EXAMPLE_OPTIONS);
  if (view.invalidBudget) return <p className="text-sm">Enter a plain dollar amount.</p>;
  if (view.needsBudget) return <p className="text-sm">Enter a budget to use this mode. Nothing is being checked.</p>;
  return (
    <div className="text-sm leading-6">
      <h3 className="font-medium">Example options</h3>
      <ul className="mt-2 space-y-3">
        {view.rows.map((row) => (
          <OptionRow key={row.id} row={row} />
        ))}
      </ul>
      {view.provisional ? <p className="mt-3 text-xs leading-5 text-[#3c4043]">{PROVISIONAL_NOTE}</p> : null}
    </div>
  );
}

function OptionRow({ row }: { row: RankedOption }) {
  return (
    <li className="list-none">
      <p className="text-[#202124]">
        {row.name}
      </p>
      {row.label ? <p>{row.label}</p> : null}
      <p className="text-[#3c4043]">{row.detail}</p>
    </li>
  );
}
