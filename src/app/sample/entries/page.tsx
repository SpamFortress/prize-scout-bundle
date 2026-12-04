"use client";

import { EntriesPreview } from "@/app/design-preview/entries-preview";

export default function SampleEntriesPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 pt-20 pb-16">
      <p className="mb-4 bg-[#fef7e0] px-4 py-3 text-sm font-medium text-[#202124]">
        Sample entries. Not your Saved or Entries tab. Nothing here is a discovered contest.
      </p>
      <EntriesPreview />
    </main>
  );
}
