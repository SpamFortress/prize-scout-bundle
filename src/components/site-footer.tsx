import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-[#ebebeb] px-4 py-6 text-center text-sm text-[#3c4043]" data-site-footer="yes">
      <nav aria-label="Legal" className="flex justify-center gap-4">
        <Link href="/privacy" className="text-[#1a0dab] hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="text-[#1a0dab] hover:underline">
          Terms
        </Link>
      </nav>
      <p className="mt-2">John W Winters IV · Bonners Ferry, Idaho</p>
    </footer>
  );
}
