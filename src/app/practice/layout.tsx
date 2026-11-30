"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { EntriesPreview } from "@/app/design-preview/entries-preview";

function PracticeShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const params = useSearchParams();
  if (path.startsWith("/practice/profile") || path.startsWith("/practice/casino") || path.startsWith("/practice/checked")) return children;
  const scope = path.startsWith("/practice/saved") ? "saved" : path.startsWith("/practice/entries") ? "entries" : "home";
  if (scope === "home") return <EntriesPreview scope="home" front={params.get("front") === "1"} />;
  return (
    <main className="mx-auto max-w-5xl px-4 pt-20 pb-16">
      <EntriesPreview scope={scope} />
    </main>
  );
}

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="px-4 pt-20 text-sm text-[#70757a]">Loading…</p>}>
      <PracticeShell>{children}</PracticeShell>
    </Suspense>
  );
}
