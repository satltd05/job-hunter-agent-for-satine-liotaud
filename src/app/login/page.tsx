import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandMark } from "@/components/shell/BrandMark";
import { LoginForm } from "./LoginForm";
import { isLocked } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

const owner = process.env.OWNER_NAME?.trim() || "Satine Liotaud";

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="glass-strong w-full max-w-sm rounded-3xl p-8">
        <div className="flex items-center gap-3">
          <BrandMark size={40} />
          <div className="leading-tight">
            <p className="font-display text-lg font-semibold text-ink">Job Hunter Agent</p>
            <p className="text-sm text-fog">for {owner}</p>
          </div>
        </div>
        <Suspense fallback={<div className="mt-8 h-28" />}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function LoginBody({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (isLocked()) {
    return (
      <div className="mt-8 space-y-2 text-sm text-mist">
        <p className="font-medium text-amber">This dashboard is locked.</p>
        <p>
          It is deployed without a password. Add an APP_PASSWORD environment variable in Vercel (Project, Settings, Environment
          Variables), then redeploy.
        </p>
      </div>
    );
  }
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return <LoginForm next={safeNext} />;
}
