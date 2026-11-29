import React from "react";
import { meterLine } from "@/domain/donations";

export function DonationMeter({
  coveredUsd,
  budgetUsd,
  bonus,
  claimCode,
  donationUrl,
  compact = false,
}: {
  coveredUsd: number;
  budgetUsd: number;
  bonus: number;
  claimCode?: string;
  donationUrl?: string | null;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <p id="donation-meter" data-donation-meter="yes" className="mt-8 text-xs leading-5 text-[#70757a]">
        {meterLine(coveredUsd, budgetUsd)}
        {" · "}
        <span data-bonus-balance="yes">Bonus searches: {bonus}</span>
        {claimCode ? (
          <>
            {" · "}
            <span data-claim-code="yes">Ko-fi code {claimCode}</span>
          </>
        ) : null}
        {donationUrl ? (
          <>
            {" · "}
            <a href={donationUrl} className="text-[#1a0dab] hover:underline" data-donation-link="yes">
              Donate
            </a>
          </>
        ) : null}
      </p>
    );
  }
  return (
    <section data-donation-meter="yes" className="mt-6 space-y-2 text-sm text-[#3c4043]">
      <p>{meterLine(coveredUsd, budgetUsd)}</p>
      <p data-bonus-balance="yes">Your bonus searches: {bonus}</p>
      {claimCode ? <p data-claim-code="yes">Ko-fi message code: {claimCode}</p> : null}
      {donationUrl ? (
        <a href={donationUrl} className="text-[#1a0dab] hover:underline" data-donation-link="yes">
          Donate
        </a>
      ) : null}
    </section>
  );
}
