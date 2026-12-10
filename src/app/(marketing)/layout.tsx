import Link from "next/link";
import { Wordmark } from "@/components/Logo";
import { SiteNav } from "@/components/marketing/SiteNav";

const REPO = "https://github.com/shashank-mahato/Yieldpoint";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <SiteNav />
      <main className="flex-1">{children}</main>
      <footer className="border-t border-rule bg-paper">
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 grid sm:grid-cols-[1fr_auto] gap-10">
          <div>
            <Wordmark />
            <p className="text-[14px] text-graphite mt-3 max-w-[44ch]">
              Stress-test AI agents against their own policy. Open source under the MIT license.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-14 gap-y-2.5 text-[14px]">
            <span className="font-semibold text-[13px] text-mist">Product</span>
            <span className="font-semibold text-[13px] text-mist">Project</span>
            <Link href="/dashboard" className="text-graphite hover:text-ink">
              Dashboard
            </Link>
            <a href={REPO} target="_blank" rel="noreferrer" className="text-graphite hover:text-ink">
              Source code
            </a>
            <Link href="/suites/new" className="text-graphite hover:text-ink">
              New test suite
            </Link>
            <a href={`${REPO}#readme`} target="_blank" rel="noreferrer" className="text-graphite hover:text-ink">
              Documentation
            </a>
            <Link href="/ops" className="text-graphite hover:text-ink">
              Operations
            </Link>
            <a href={`${REPO}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="text-graphite hover:text-ink">
              License
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
