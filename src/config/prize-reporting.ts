/** IRS information-return threshold for prizes. One place, so the tax screen and the row use the same figure. */

/** Prizes paid in 2026. */
export const PRIZE_1099_THRESHOLD_2026_USD = 2_000;

/** Prizes paid in 2027. IRS Rev. Proc. 2026-35 § .52. */
export const PRIZE_1099_THRESHOLD_2027_USD = 2_100;

/** Prizes paid in 2025 or earlier. */
export const PRIZE_1099_LEGACY_THRESHOLD_USD = 600;

export const PRIZE_1099_ADJUSTS = "The IRS adjusts the threshold each year.";

/** Published threshold for the payment year. Later years are not invented. A missing year is not assumed. */
export function prize1099Threshold(prizeYear: number | null): number | null {
  if (prizeYear === null) return null;
  if (prizeYear <= 2025) return PRIZE_1099_LEGACY_THRESHOLD_USD;
  if (prizeYear === 2026) return PRIZE_1099_THRESHOLD_2026_USD;
  if (prizeYear === 2027) return PRIZE_1099_THRESHOLD_2027_USD;
  return null;
}

export function prize1099Line(prizeYear: number | null): string {
  const threshold = prize1099Threshold(prizeYear);
  if (prizeYear === null || threshold === null) {
    return `The 1099 threshold is chosen by the year the prize is paid. ${PRIZE_1099_ADJUSTS} A figure for this year is not published here.`;
  }
  const amount = threshold.toLocaleString("en-US");
  const still = `Prizes under $${amount} are still taxable income; a 1099 just isn't required.`;
  return `Sponsors issue a 1099 at $${amount} for prizes paid in ${prizeYear}. ${still} ${PRIZE_1099_ADJUSTS}`;
}

export interface SponsorPrize {
  sponsor: string;
  arvUsd: number | null;
  paymentYear: number | null;
}

function sponsorKey(sponsor: string): string {
  return sponsor.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Sum stated prizes for one sponsor in one payment year. A missing ARV is not counted. */
export function sponsorPrizeTotal(rows: readonly SponsorPrize[], sponsor: string, paymentYear: number): number {
  const key = sponsorKey(sponsor);
  return rows.reduce((total, row) => {
    if (sponsorKey(row.sponsor) !== key || row.paymentYear !== paymentYear || row.arvUsd === null) return total;
    return total + row.arvUsd;
  }, 0);
}

/** Flag when that sponsor's stated prizes for the payment year reach the published threshold. */
export function sponsor1099Flag(rows: readonly SponsorPrize[], sponsor: string, paymentYear: number | null): string | null {
  if (paymentYear === null) return null;
  const threshold = prize1099Threshold(paymentYear);
  if (threshold === null) return null;
  const total = sponsorPrizeTotal(rows, sponsor, paymentYear);
  if (total < threshold) return null;
  return `This sponsor's stated prizes for ${paymentYear} total $${total.toLocaleString("en-US")}, at or above the $${threshold.toLocaleString("en-US")} 1099 threshold.`;
}
