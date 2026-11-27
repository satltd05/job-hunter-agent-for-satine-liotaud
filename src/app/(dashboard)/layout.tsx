import { AccessBoundary } from "@/components/shell/AccessBoundary";
import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/shell/BrandMark";
import { IntegrationHealth } from "@/components/shell/IntegrationHealth";
import { NavLinks, NavList } from "@/components/shell/NavLinks";
import { StorageBanner } from "@/components/shell/StorageBanner";
import { Skeleton } from "@/components/ui";

const owner = process.env.OWNER_NAME?.trim() || "Satine Liotaud";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1500px] flex-col gap-4 p-3 sm:p-4 lg:flex-row lg:gap-6 lg:p-6">
      <aside className="glass flex flex-col gap-5 rounded-3xl p-4 lg:sticky lg:top-6 lg:h-[calc(100dvh-3rem)] lg:w-64 lg:shrink-0">
        <Link href="/" className="flex items-center gap-3 rounded-xl px-1">
          <BrandMark />
          <span className="min-w-0 leading-tight">
            <span className="font-display block text-[15px] font-semibold tracking-tight text-ink">Job Hunter Agent</span>
            <span className="block truncate text-xs text-fog">for {owner}</span>
          </span>
        </Link>
        <Suspense fallback={<NavList pathname={null} />}>
          <NavLinks />
        </Suspense>
        <div className="mt-auto hidden lg:block">
          <Suspense fallback={<Skeleton className="h-28" />}>
            <IntegrationHealth />
          </Suspense>
        </div>
      </aside>
      <main id="main" className="min-w-0 flex-1 pb-10">
        <Suspense fallback={null}>
          <StorageBanner />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-96" />}><AccessBoundary>{children}</AccessBoundary></Suspense>
      </main>
    </div>
  );
}
