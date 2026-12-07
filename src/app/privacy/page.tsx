import Link from "next/link";
import { contactEmail, contactEmailIsPlaceholder } from "@/domain/contact";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Privacy · Prize Scout",
  description: "What Prize Scout stores, what it sends to Brave and Ko-fi, and how to delete it.",
};

export default function PrivacyPage() {
  const email = contactEmail();
  const placeholder = contactEmailIsPlaceholder(email);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 pt-20 pb-16 text-[#202124]">
      <h1 className="text-3xl font-normal">Privacy</h1>
      <p className="text-sm text-[#3c4043]">
        Effective date: Nov 28, 2026. Last updated: Nov 28, 2026.
      </p>
      <p className="text-sm text-[#3c4043]">
        Prize Scout is run by the operator. This page describes what this app actually stores and sends. It is not a legal opinion. The operator should review it before it is published.
      </p>

      <h2 className="text-xl">No account</h2>
      <p className="text-sm text-[#3c4043]">
        There is no sign-up, no password, and no email login. On the hosted app, the first visit creates a random private id and stores it in a cookie named <span className="font-medium">ps_id</span>. The cookie is HttpOnly and SameSite=Lax. It is marked Secure when the site is not on this computer&apos;s loopback address. The value is signed so a forged cookie is rejected. It can last up to 400 days. The Mac practice copy on one computer uses a single owner id for that computer instead of a separate id per browser.
      </p>

      <h2 className="text-xl">What is stored for that id</h2>
      <p className="text-sm text-[#3c4043]">
        When the app is hosted, these documents sit in Cloudflare D1, one set per browser id. On the Mac practice copy they are files under <span className="font-medium">data/</span> for the owner id.
      </p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-[#3c4043]">
        <li>Search usage counts: how many searches ran, a hash of the browser id for the day, and which queries were already counted that day. The hash is not your email.</li>
        <li>A same-day search cache: the listings returned for a query. It is dropped when the search-cap day changes, and when the app build changes. The day boundary is midnight Pacific.</li>
        <li>Add-on checks: the page address, a snapshot of the page you checked, the note, and the end date the add-on read.</li>
        <li>The add-on pairing token for that browser, and the previous token after you rotate it.</li>
        <li>The server can also keep documents named saved, entries, and profile if a request sends them. The Profile screen in this app does not send them. Country, state, age, and the contest email on that screen stay in the open tab&apos;s memory only. They are not written to browser storage or the server by that screen.</li>
        <li>Donation records, described below.</li>
        <li>Facts you confirm from a page you opened: the contest address, the fact, this browser id, and a salted hash of the network address mixed with the day. The raw address is not stored. That hash changes the next day. The daily count of rewards for an address stays in memory and is dropped when the server stops.</li>
      </ul>

      <h2 className="text-xl">Brave Search</h2>
      <p className="text-sm text-[#3c4043]">
        If a Brave Search key is configured on the server, the words you type in search are sent to Brave Search, a third party, as a search query. Brave&apos;s own policy is at{" "}
        <a className="text-[#1a0dab] hover:underline" href="https://search.brave.com/help/privacy-policy">
          https://search.brave.com/help/privacy-policy
        </a>
        . The key stays on the server. Without a key, the app does not call Brave. A repeat of the same query on the same cap day is answered from the cache and is not sent again.
      </p>

      <h2 className="text-xl">Ko-fi donations</h2>
      <p className="text-sm text-[#3c4043]">
        Ko-fi processes the payment. Ko-fi holds the donor&apos;s name and email. Prize Scout receives a webhook. It keeps the amount, the currency, the time, whether a claim code matched a browser, and a salted hash of the email if Ko-fi sent one. It does not keep the donor&apos;s name. It does not keep the message text. It does keep a claim code when the message contains one, so the gift can be matched to a browser. The webhook token is checked and is not written to the donation record.
      </p>

      <h2 className="text-xl">Rate limits and IP addresses</h2>
      <p className="text-sm text-[#3c4043]">
        Search, the add-on check, donations, the profile document route, and pairing-token rotation are limited to 60 requests a minute for one browser id and 120 a minute for one address. The address is the first value in the X-Forwarded-For header, cut to 64 characters. If that header is missing, the hostname of the request URL is used instead, which may be the site name rather than an IP. Those counts live only in the server&apos;s memory for a 60-second window. They are not written to D1 or to files. They are gone when the window slides past or the server process stops.
      </p>

      <h2 className="text-xl">No sale, no ads, no trackers</h2>
      <p className="text-sm text-[#3c4043]">
        Prize Scout does not sell personal information and does not share it for advertising. The app does not load an analytics service, an ad network, or a tracker script. Contest pages you open may run their own trackers. That is the sponsor&apos;s page, not this app.
      </p>

      <h2 className="text-xl">Prefill stays on your device</h2>
      <p className="text-sm text-[#3c4043]">
        A bookmarklet can type name, email, phone, street, city, state, ZIP, and date of birth into a free sponsor form you already opened. It does not type anything when the page has a donation or contribution label, or a paid, purchase, or order path, even if a free method is also on that page. The same refusal applies to the add-on filler. That typing, when it happens, stays in your browser. Prize Scout does not send those prefill fields to its server. Name, phone, street, and date of birth are not stored on the Profile screen. The Chrome add-on stores the pairing token and the practice-app address in the extension&apos;s own local storage on your computer. When you click Check this tab, it sends the open page&apos;s text to the app you paired, which is the practice app on 127.0.0.1 unless you point it somewhere else.
      </p>

      <h2 className="text-xl">How to delete data</h2>
      <p className="text-sm text-[#3c4043]">
        Use Delete my data on the Profile page. Confirm the step. On the Mac practice copy, which keeps the operator&apos;s own files, type DELETE as well. That removes the documents stored for this browser id: usage counts, the search cache, saved items, entries, profile, add-on checks, the pairing token, and check confirmations and their credits. It then clears the ps_id cookie. Donation amounts stay in the ledger without this browser&apos;s id, the claim codes for this id are removed, and any remaining bonus searches are lost. You do not need to email anyone to delete that data. A later visit on the hosted app gets a new id. The search cache would also have expired at the next cap-day reset. Donor bonus searches do not expire unless the operator sets an expiry, until you delete them here. Rate-limit counts last about a minute in memory and are not a stored document.
      </p>

      <h2 className="text-xl">Children and age</h2>
      <p className="text-sm text-[#3c4043]">
        Prize Scout is not for children under 13. Do not use it if you are under 13. You should be 18 or older, or the age a contest&apos;s own rules require, before you enter a sweepstakes. The app does not check your age before you search. An age you type on Profile is used only in that tab to compare with rules, and that screen does not save it.
      </p>

      <h2 className="text-xl">Contact</h2>
      <p className="text-sm text-[#3c4043]">
        Prize Scout. Email{" "}
        <a className="text-[#1a0dab] hover:underline" href={`mailto:${email}`}>
          {email}
        </a>
        {placeholder ? " (placeholder — the operator replaces PRIZE_SCOUT_CONTACT_EMAIL before publication)." : "."} Deletion uses the Profile button and does not need this address.
      </p>
      <p className="text-sm">
        <Link href="/terms" className="text-[#1a0dab] hover:underline">
          Terms
        </Link>
      </p>
    </main>
  );
}
