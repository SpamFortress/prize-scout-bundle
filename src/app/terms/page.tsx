import Link from "next/link";

export const metadata = {
  title: "Terms · Prize Scout",
  description: "What Prize Scout is, what it will not do, and the rules for using it.",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 pt-20 pb-16 text-[#202124]">
      <h1 className="text-3xl font-normal">Terms</h1>
      <p className="text-sm text-[#3c4043]">
        Effective date: Nov 28, 2026. Last updated: Nov 28, 2026.
      </p>
      <p className="text-sm text-[#3c4043]">
        These terms are between you and the operator of Prize Scout, for the Prize Scout app and its Chrome add-on. This page is not legal advice. The operator should review it before it is published.
      </p>

      <h2 className="text-xl">A search and organizing tool</h2>
      <p className="text-sm text-[#3c4043]">
        Prize Scout helps you find and keep track of sweepstakes pages. It is not a sponsor, not a prize provider, and not affiliated with the contests it lists. It does not guarantee that a listing is real, current, complete, or that you will win anything. Listings can be wrong or out of date.
      </p>

      <h2 className="text-xl">Official rules control</h2>
      <p className="text-sm text-[#3c4043]">
        Each contest&apos;s official rules control that contest. You are responsible for eligibility, for taxes, and for following those rules. Prize Scout&apos;s notes are a reading aid. They do not replace the sponsor&apos;s rules.
      </p>

      <h2 className="text-xl">You press Submit</h2>
      <p className="text-sm text-[#3c4043]">
        Prize Scout never submits an entry. You press the sponsor&apos;s Submit button yourself. It does not fill a page that has a donation or contribution label, or a paid, purchase, or order path, even when that page also has a free method. The note says: This page has a paid or donation option. Fill the free entry form yourself. It does not help with automated or bulk entry, captcha solving, or breaking a contest&apos;s rules. Some hosts are open-only: the page may open, and nothing is filled.
      </p>

      <h2 className="text-xl">Free searches and donations</h2>
      <p className="text-sm text-[#3c4043]">
        The hosted app includes 10 free searches a day for a browser, unless the operator sets a different cap. Donations through Ko-fi are voluntary gifts. They are non-refundable. They do not buy a service, a subscription, or a guaranteed number of searches. Bonus searches and community-pool searches may change or end, including when a monthly spending ceiling or a daily pool cap is reached. Nothing in the app tops up a balance by itself.
      </p>

      <h2 className="text-xl">Acceptable use</h2>
      <p className="text-sm text-[#3c4043]">
        Do not scrape Prize Scout, overload it, try to forge another browser&apos;s cookie, or use it to break a sponsor&apos;s rules. The app may refuse requests that come too fast. That limit is about one minute of recent requests in server memory.
      </p>

      <h2 className="text-xl">No warranties</h2>
      <p className="text-sm text-[#3c4043]">
        The app is provided as is. There is no warranty of accuracy, availability, or fitness for a particular purpose, to the extent the law allows that disclaimer.
      </p>

      <h2 className="text-xl">Limitation of liability</h2>
      <p className="text-sm text-[#3c4043]">
        To the extent the law allows, the operator is not liable for lost prizes, wrong listings, donation amounts, or other indirect or consequential damages from using Prize Scout. If a liability remains, it is limited to the amount you donated to this project in the three months before the claim, or ten dollars if you donated nothing.
      </p>

      <h2 className="text-xl">Governing law</h2>
      <p className="text-sm text-[#3c4043]">
        These terms are governed by the laws of the state where the operator resides, without regard to conflict-of-law rules. Courts in that state are the venue, except where the law says a consumer cannot waive a local forum.
      </p>

      <h2 className="text-xl">Changes</h2>
      <p className="text-sm text-[#3c4043]">
        These terms may change. The Last updated date on this page will change with them. Continuing to use Prize Scout after that date means you accept the new terms.
      </p>
      <p className="text-sm">
        <Link href="/privacy" className="text-[#1a0dab] hover:underline">
          Privacy
        </Link>
      </p>
    </main>
  );
}
