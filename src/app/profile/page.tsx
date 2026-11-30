"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { FORTRESS_CHAT_ASK } from "@/domain/chat";
import {
  describeFortressDraft,
  FORTRESS_DRAFT_BUTTON,
  FORTRESS_DRAFT_EXPLAIN,
  FORTRESS_DRAFT_READY,
  IDENTITY_CHAT_LABEL,
  IDENTITY_REMOVAL_ASK,
  IDENTITY_REMOVAL_GUIDANCE,
} from "@/domain/fortress";
import { COUNTRIES, US_STATES } from "@/domain/geo";
import { profileIsNotSaved } from "@/domain/profile";
import { CHAT_URL } from "@/domain/types";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AddonPairingToken } from "@/components/addon-pairing-token";
import { DeleteMyData } from "@/components/delete-my-data";
import { CleanupRow } from "@/components/cleanup-row";
import { useScout } from "@/components/scout-provider";
import { cn } from "@/lib/utils";

export default function ProfilePage() {
  const scout = useScout();
  const [personalDraft, setPersonalDraft] = useState("");
  const [dedicatedDraft, setDedicatedDraft] = useState(scout.profile.dedicatedEmail ?? "");
  const [creditLine, setCreditLine] = useState("");
  useEffect(() => {
    let stop = false;
    fetch("/api/rewards")
      .then((response) => response.json())
      .then((body: { ok?: boolean; earned?: number; pending?: number }) => {
        if (stop || !body.ok) return;
        setCreditLine(`Earned bonus searches: ${body.earned ?? 0}. Pending checks: ${body.pending ?? 0}.`);
      })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
  }, []);
  const unsaved = profileIsNotSaved();
  const countries = Object.entries(COUNTRIES).sort((a, b) => a[1].localeCompare(b[1]));
  const states = Object.entries(US_STATES).sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="pt-12 text-3xl font-normal text-[#202124]">Profile</h1>
      <p className="mt-2 text-sm">
        <Link href="/privacy" className="text-[#1a0dab] hover:underline">
          Privacy
        </Link>
        {" · "}
        <Link href="/terms" className="text-[#1a0dab] hover:underline">
          Terms
        </Link>
      </p>
      <AddonPairingToken />
      <p className="mt-2 text-sm text-[#70757a]">{unsaved.reason}</p>
      {creditLine ? <p className="mt-2 text-sm text-[#3c4043]" data-check-credit="yes">{creditLine}</p> : null}
      {scout.notice ? <p className="mt-4 text-sm">{scout.notice}</p> : null}
      <form className="mt-6 space-y-5" onSubmit={(event) => event.preventDefault()} data-entry-identity="yes">
        <p className="text-sm text-[#70757a]">These fields stay in this tab. They are not sent to a server and they are not sample data.</p>
        {(
          [
            ["firstName", "First name"],
            ["lastName", "Last name"],
            ["email", "Email"],
            ["phone", "Phone"],
            ["address1", "Street address"],
            ["address2", "Street address 2"],
            ["city", "City"],
            ["state", "State"],
            ["zip", "ZIP"],
            ["country", "Country"],
            ["dob", "Date of birth"],
            ["gender", "Gender, optional"],
            ["x", "X"],
            ["instagram", "Instagram"],
            ["facebook", "Facebook"],
            ["tiktok", "TikTok"],
            ["youtube", "YouTube"],
            ["ffl", "Preferred FFL dealer, optional"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="block text-sm">
            {label}
            <Input aria-label={label} className="mt-1 h-11 rounded-full px-4" value={scout.entryIdentity[key]} onChange={(event) => scout.setEntryIdentity({ [key]: event.target.value })} />
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={scout.entryIdentity.tagPerSponsor} onChange={(event) => scout.setEntryIdentity({ tagPerSponsor: event.target.checked })} />
          Add a per-sponsor tag to the email when a form allows it
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={scout.entryIdentity.ageConfirm} onChange={(event) => scout.setEntryIdentity({ ageConfirm: event.target.checked })} />
          I confirm I meet the age this contest states
        </label>
        <label className="block text-sm">
          Country for eligibility
          <select
            aria-label="Country"
            className="mt-1 h-11 w-full rounded-full border border-[#dfe1e5] bg-white px-4"
            value={scout.profile.country ?? ""}
            onChange={(event) => scout.patchProfile({ country: event.target.value || null })}
          >
            <option value="">Not entered</option>
            {countries.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {scout.profile.country === "US" ? (
          <label className="block text-sm">
            State
            <select
              aria-label="State"
              className="mt-1 h-11 w-full rounded-full border border-[#dfe1e5] bg-white px-4"
              value={scout.profile.state ?? ""}
              onChange={(event) => scout.patchProfile({ state: event.target.value || null })}
            >
              <option value="">Not entered</option>
              {states.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block text-sm">
          Age
          <Input
            inputMode="numeric"
            aria-label="Age"
            className="mt-1 h-11 rounded-full px-4"
            value={scout.profile.age ?? ""}
            onChange={(event) => {
              const raw = event.target.value.trim();
              scout.patchProfile({ age: raw === "" ? null : Number(raw) });
            }}
          />
        </label>
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Email</legend>
          <Label className="items-start gap-2 font-normal">
            <input
              type="radio"
              name="email-mode"
              checked={scout.profile.emailMode === "dedicated"}
              onChange={() => scout.patchProfile({ emailMode: "dedicated" })}
            />
            Dedicated address you already use
          </Label>
          {scout.profile.emailMode === "dedicated" ? (
            <Input
              aria-label="Dedicated email"
              autoComplete="off"
              className="h-11 rounded-full px-4"
              value={dedicatedDraft}
              placeholder="name@example.com"
              onChange={(event) => setDedicatedDraft(event.target.value)}
              onBlur={() =>
                scout.patchProfile({ dedicatedEmail: dedicatedDraft.trim() === "" ? null : dedicatedDraft.trim() })
              }
            />
          ) : null}
          <Label className="items-start gap-2 font-normal">
            <input
              type="radio"
              name="email-mode"
              checked={scout.profile.emailMode === "personal"}
              onChange={() => scout.patchProfile({ emailMode: "personal" })}
            />
            Personal address from your vault, typed only to fill a sponsor form
          </Label>
          {scout.profile.emailMode === "personal" ? (
            <div>
              <p className="mb-2 text-sm text-[#70757a]">
                This field is not saved. Ask chat for the vault address, then type it when you are filling the sponsor&apos;s form.
              </p>
              <Input
                aria-label="Personal email draft"
                autoComplete="off"
                className="h-11 rounded-full px-4"
                value={personalDraft}
                onChange={(event) => setPersonalDraft(event.target.value)}
              />
            </div>
          ) : null}
          <Label className="items-start gap-2 font-normal text-[#70757a]">
            <input type="radio" name="email-mode" disabled checked={false} />
            Email Fortress — not connected
          </Label>
        </fieldset>
        <div className="rounded-2xl border border-[#dfe1e5] p-4">
          <p className="text-sm text-[#4d5156]">{FORTRESS_DRAFT_EXPLAIN}</p>
          <Button
            type="button"
            variant="outline"
            className="mt-3 rounded-full"
            onClick={() => scout.prepareFortressDraft()}
          >
            {scout.profile.fortressDraftPrepared ? FORTRESS_DRAFT_READY : FORTRESS_DRAFT_BUTTON}
          </Button>
          {scout.fortress ? <p className="mt-3 text-sm">{describeFortressDraft(scout.fortress)}</p> : null}
          <p className="mt-3 text-sm text-[#202124]">{FORTRESS_CHAT_ASK}</p>
          <a href={CHAT_URL} className={cn(buttonVariants({ variant: "outline" }), "mt-3 inline-flex rounded-full")}>
            Return to Prize Scout chat
          </a>
          <CleanupRow />
          <p className="mt-4 text-sm text-[#4d5156]">{IDENTITY_REMOVAL_GUIDANCE}</p>
          <p className="mt-3 text-sm text-[#202124]">{IDENTITY_REMOVAL_ASK}</p>
          <a href={CHAT_URL} className="mt-3 inline-flex text-sm text-[#1a0dab] hover:underline">
            {IDENTITY_CHAT_LABEL}
          </a>
        </div>
      </form>
      <DeleteMyData onDeleted={() => scout.clearEntryIdentity()} />
    </main>
  );
}
