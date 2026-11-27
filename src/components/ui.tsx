import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { SOURCES } from "@/lib/sources";
import type { CollectionMode, JobSource } from "@/lib/types";

export function Panel({
  children,
  className,
  strong,
  as: Tag = "section",
  ...rest
}: {
  children: ReactNode;
  className?: string;
  strong?: boolean;
  as?: "section" | "div" | "article" | "aside";
} & Omit<ComponentProps<"section">, "className" | "children" | "ref">) {
  return (
    <Tag className={clsx(strong ? "glass-strong" : "glass", "rounded-3xl", className)} {...rest}>
      {children}
    </Tag>
  );
}

export function PanelHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header className={clsx("flex flex-wrap items-start justify-between gap-3", className)}>
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold tracking-tight text-ink">{title}</h2>
        {description ? <p className="mt-1 max-w-prose text-sm text-fog">{description}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
    </header>
  );
}

type Tone = "neutral" | "mint" | "iris" | "amber" | "danger" | "ok";

const toneClass: Record<Tone, string> = {
  neutral: "border-white/10 bg-white/[0.06] text-mist",
  mint: "border-fit-hi/30 bg-fit-hi/10 text-fit-hi",
  iris: "border-iris/30 bg-iris/10 text-iris",
  amber: "border-amber/35 bg-amber/10 text-amber",
  danger: "border-danger/35 bg-danger/10 text-danger",
  ok: "border-ok/30 bg-ok/10 text-ok",
};

export function Pill({
  children,
  tone = "neutral",
  className,
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={clsx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium",
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SourceBadge({ source, className }: { source: JobSource; className?: string }) {
  const meta = SOURCES[source];
  return (
    <span className={clsx("inline-flex items-center gap-1.5 text-xs text-mist", className)}>
      <span className="size-2 rounded-full" style={{ background: meta.color }} aria-hidden />
      {meta.label}
    </span>
  );
}

export function ModeBadge({ mode }: { mode: CollectionMode }) {
  if (mode === "sample") return <SampleBadge />;
  return mode === "cloud_api" ? (
    <Pill tone="mint" title="Collected automatically in the cloud via the official France Travail API">
      Cloud API
    </Pill>
  ) : (
    <Pill tone="iris" title="Collected by the Chrome extension from a page you opened">
      Chrome extension
    </Pill>
  );
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <Pill tone="amber" className={className} title="Fictional demo listing — not a real job offer">
      Sample data
    </Pill>
  );
}

export function MethodBadge({ method }: { method: "gemini" | "heuristic" | "template" | null }) {
  if (!method) return null;
  if (method === "gemini") return <Pill tone="mint">Gemini</Pill>;
  return (
    <Pill tone="neutral" title="Gemini was not used: deterministic keyword-based fallback">
      {method === "heuristic" ? "Heuristic estimate" : "Template"}
    </Pill>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonClass: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-b from-iris to-iris-strong text-night shadow-[0_8px_24px_-12px_rgba(167,139,250,0.9)] hover:brightness-110",
  secondary: "border border-white/14 bg-white/[0.07] text-ink hover:bg-white/[0.12]",
  ghost: "text-mist hover:bg-white/[0.07] hover:text-ink",
  danger: "border border-danger/40 bg-danger/10 text-danger hover:bg-danger/20",
};

export function buttonStyles(variant: ButtonVariant = "secondary", size: "sm" | "md" = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background,filter,color] disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm",
    buttonClass[variant],
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <button className={clsx(buttonStyles(variant, size), className)} {...props} />;
}

export function ButtonLink({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: "sm" | "md" }) {
  return <Link className={clsx(buttonStyles(variant, size), className)} {...props} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="glass-inset flex flex-col items-start gap-3 rounded-2xl p-6">
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      {children ? <div className="max-w-prose text-sm text-fog">{children}</div> : null}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("animate-pulse rounded-2xl bg-white/[0.05] motion-reduce:animate-none", className)} />;
}

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-sm text-fog sm:text-base">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function StatusDot({ state }: { state: "ok" | "warn" | "off" | "error" }) {
  const color =
    state === "ok" ? "bg-ok" : state === "warn" ? "bg-amber" : state === "error" ? "bg-danger" : "bg-dim";
  return <span className={clsx("inline-block size-2 shrink-0 rounded-full", color)} aria-hidden />;
}
