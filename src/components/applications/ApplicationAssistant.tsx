"use client";

import clsx from "clsx";
import { Download, Mail, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, MethodBadge, Pill, buttonStyles } from "@/components/ui";
import { api } from "@/lib/client-api";
import { formatDateTime } from "@/lib/format";
import { APPLICATION_STATUSES } from "@/lib/sources";
import type { Application, ApplicationStatus } from "@/lib/types";

interface GmailState {
  configured: boolean;
  connected: boolean;
  email: string | null;
}

type Draft = Pick<Application, "coverLetter" | "recipientEmail" | "emailSubject" | "emailBody" | "attachCv" | "notes">;

const fieldClass =
  "w-full rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-ink placeholder:text-dim outline-none focus-visible:border-fit-hi/60";

function pickDraft(a: Application): Draft {
  return {
    coverLetter: a.coverLetter,
    recipientEmail: a.recipientEmail,
    emailSubject: a.emailSubject,
    emailBody: a.emailBody,
    attachCv: a.attachCv,
    notes: a.notes,
  };
}

export function ApplicationAssistant({
  jobId,
  initial,
  gmail,
  hasCv,
  isSample,
  geminiConfigured,
}: {
  jobId: string;
  initial: Application | null;
  gmail: GmailState;
  hasCv: boolean;
  isSample: boolean;
  geminiConfigured: boolean;
}) {
  const router = useRouter();
  const [app, setApp] = useState<Application | null>(initial);
  const [draft, setDraft] = useState<Draft | null>(initial ? pickDraft(initial) : null);
  const [language, setLanguage] = useState<"fr" | "en">(initial?.letterLanguage ?? "fr");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  const [approved, setApproved] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const dirty =
    app && draft
      ? (Object.keys(draft) as (keyof Draft)[]).some((k) => (draft[k] ?? null) !== (app[k] ?? null))
      : false;

  function update<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => (d ? { ...d, [key]: value } : d));
  }

  async function run<T>(key: string, fn: () => Promise<T>): Promise<T | undefined> {
    setBusy(key);
    setNotice(null);
    try {
      return await fn();
    } catch (e) {
      setNotice({ tone: "error", text: (e as Error).message });
      return undefined;
    } finally {
      setBusy(null);
    }
  }

  function accept(next: Application) {
    setApp(next);
    setDraft(pickDraft(next));
  }

  async function save(): Promise<Application | null> {
    if (!app || !draft) return null;
    if (!dirty) return app;
    const r = await api<{ application: Application }>(`/api/applications/${app.id}`, { method: "PATCH", json: draft });
    accept(r.application);
    return r.application;
  }

  const start = () =>
    run("start", async () => {
      const r = await api<{ application: Application }>("/api/applications", { method: "POST", json: { jobId } });
      accept(r.application);
      router.refresh();
    });

  const generate = () =>
    run("generate", async () => {
      if (!app) return;
      const r = await api<{ application: Application; warning: string | null }>(`/api/applications/${app.id}/generate`, {
        method: "POST",
        json: { language },
      });
      accept(r.application);
      setNotice(r.warning ? { tone: "warn", text: r.warning } : { tone: "ok", text: "Cover letter, email and CV tips are ready. Review and edit them below." });
      router.refresh();
    });

  const saveChanges = () =>
    run("save", async () => {
      await save();
      setNotice({ tone: "ok", text: "Changes saved." });
    });

  const createDraft = () =>
    run("draft", async () => {
      const saved = await save();
      if (!saved) return;
      const r = await api<{ application: Application }>(`/api/applications/${saved.id}/gmail-draft`, { method: "POST" });
      accept(r.application);
      setNotice({ tone: "ok", text: "Draft saved in your Gmail drafts. Nothing has been sent." });
      router.refresh();
    });

  const openReview = () =>
    run("review", async () => {
      await save();
      setApproved(false);
      dialogRef.current?.showModal();
    });

  const send = () =>
    run("send", async () => {
      if (!app) return;
      const r = await api<{ application: Application }>(`/api/applications/${app.id}/gmail-send`, {
        method: "POST",
        json: { confirmed: true, to: app.recipientEmail ?? "", subject: app.emailSubject ?? "", body: app.emailBody ?? "" },
      });
      accept(r.application);
      dialogRef.current?.close();
      setNotice({ tone: "ok", text: `Sent from ${gmail.email ?? "your Gmail"} on ${formatDateTime(r.application.sentAt)}.` });
      router.refresh();
    });

  const setStatus = (status: ApplicationStatus) =>
    run("status", async () => {
      if (!app) return;
      const r = await api<{ application: Application }>(`/api/applications/${app.id}`, { method: "PATCH", json: { status } });
      accept(r.application);
      router.refresh();
    });

  if (!hasCv) {
    return (
      <p className="text-sm text-fog">
        <Link href="/cv" className="text-iris hover:underline">
          Upload your CV
        </Link>{" "}
        first: the cover letter and CV tips are written from it.
      </p>
    );
  }

  if (!app || !draft) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-fog">
          Start an application to get a tailored cover letter, suggested CV edits and a ready-to-send email.
        </p>
        <Button variant="primary" onClick={start} disabled={busy === "start"}>
          {busy === "start" ? "Starting…" : "Start application"}
        </Button>
        {notice ? <Notice {...notice} /> : null}
      </div>
    );
  }

  const sent = Boolean(app.sentAt);
  const canSend = gmail.connected && !isSample && !sent && Boolean(app.recipientEmail) && Boolean(app.emailSubject) && Boolean(app.emailBody);

  return (
    <div className="space-y-6">
      {/* 1. Generate */}
      <section aria-labelledby="gen-h" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="gen-h" className="text-sm font-medium text-ink">
            Cover letter and CV tips
          </h3>
          <MethodBadge method={app.letterMethod} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Letter language" className="inline-flex rounded-xl border border-white/10 p-0.5">
            {(["fr", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={language === l}
                onClick={() => setLanguage(l)}
                className={clsx(
                  "h-8 rounded-[10px] px-3 text-xs",
                  language === l ? "bg-white/[0.12] text-ink" : "text-fog hover:text-ink",
                )}
              >
                {l === "fr" ? "Français" : "English"}
              </button>
            ))}
          </div>
          <Button variant={app.coverLetter ? "secondary" : "primary"} onClick={generate} disabled={!!busy}>
            <Sparkles className="size-4" aria-hidden />
            {busy === "generate" ? "Writing…" : app.coverLetter ? "Regenerate" : "Generate"}
          </Button>
        </div>
        {!geminiConfigured ? (
          <p className="text-xs text-fog">Gemini is not configured, so a clearly labelled template is used instead.</p>
        ) : null}
      </section>

      {app.coverLetter != null ? (
        <>
          <section aria-labelledby="letter-h" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="letter-h" className="text-sm font-medium text-ink">
                Cover letter
              </h3>
              <a
                href={`/api/applications/${app.id}/letter`}
                className={buttonStyles("ghost", "sm")}
                aria-disabled={dirty}
                onClick={(e) => {
                  if (dirty) {
                    e.preventDefault();
                    setNotice({ tone: "warn", text: "Save your changes before downloading the PDF." });
                  }
                }}
              >
                <Download className="size-4" aria-hidden /> PDF
              </a>
            </div>
            <textarea
              value={draft.coverLetter ?? ""}
              onChange={(e) => update("coverLetter", e.target.value)}
              rows={14}
              className={clsx(fieldClass, "scroll-quiet leading-relaxed")}
              aria-label="Cover letter text"
            />
          </section>

          {app.cvSuggestions.length ? (
            <section aria-labelledby="tips-h" className="space-y-2">
              <h3 id="tips-h" className="text-sm font-medium text-ink">
                Suggested CV updates for this offer
              </h3>
              <ul className="space-y-2">
                {app.cvSuggestions.map((s, i) => (
                  <li key={i} className="glass-inset rounded-xl p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-mist">{s.section}</span>
                      <Pill tone={s.priority === "high" ? "iris" : "neutral"}>{s.priority} priority</Pill>
                    </div>
                    <p className="mt-1.5 text-sm text-ink">{s.suggestion}</p>
                    <p className="mt-1 text-xs text-fog">{s.reason}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="email-h" className="space-y-3">
            <h3 id="email-h" className="text-sm font-medium text-ink">
              Application email
            </h3>
            <label className="block space-y-1">
              <span className="text-xs text-fog">Recipient</span>
              <input
                type="email"
                value={draft.recipientEmail ?? ""}
                onChange={(e) => update("recipientEmail", e.target.value)}
                placeholder="recruiter@company.com"
                className={fieldClass}
              />
            </label>
            {!draft.recipientEmail ? (
              <p className="text-xs text-fog">
                Most offers use an online form. Leave it empty to keep a draft, or download the PDF and apply on the site.
              </p>
            ) : null}
            <label className="block space-y-1">
              <span className="text-xs text-fog">Subject</span>
              <input value={draft.emailSubject ?? ""} onChange={(e) => update("emailSubject", e.target.value)} className={fieldClass} />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-fog">Message</span>
              <textarea
                value={draft.emailBody ?? ""}
                onChange={(e) => update("emailBody", e.target.value)}
                rows={7}
                className={clsx(fieldClass, "scroll-quiet leading-relaxed")}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-mist">
              <input
                type="checkbox"
                checked={draft.attachCv}
                onChange={(e) => update("attachCv", e.target.checked)}
                className="size-4 accent-[var(--color-iris)]"
              />
              Attach my CV (the cover letter PDF is always attached)
            </label>
          </section>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-4">
            <Button onClick={saveChanges} disabled={!dirty || !!busy}>
              {busy === "save" ? "Saving…" : dirty ? "Save changes" : "Saved"}
            </Button>
            {gmail.configured && gmail.connected ? (
              <>
                <Button onClick={createDraft} disabled={!!busy || sent}>
                  <Mail className="size-4" aria-hidden />
                  {busy === "draft" ? "Saving draft…" : app.gmailDraftId ? "Update Gmail draft" : "Save as Gmail draft"}
                </Button>
                <Button variant="primary" onClick={openReview} disabled={!!busy || !canSend}>
                  <Send className="size-4" aria-hidden /> Review and send
                </Button>
              </>
            ) : (
              <Link href="/settings#gmail" className="text-sm text-iris hover:underline">
                {gmail.configured ? "Connect Gmail to create drafts" : "Set up Gmail to create drafts"}
              </Link>
            )}
          </div>
          {isSample ? (
            <p className="text-xs text-amber">Sample data: Gmail drafts work, sending is disabled for fictional offers.</p>
          ) : null}
          {app.gmailDraftId ? (
            <p className="text-xs text-fog">
              A draft is waiting in{" "}
              <a href="https://mail.google.com/mail/u/0/#drafts" target="_blank" rel="noreferrer" className="text-iris hover:underline">
                Gmail drafts
              </a>
              . It is only sent if you approve it here.
            </p>
          ) : null}
          {sent ? <p className="text-sm text-ok">Sent on {formatDateTime(app.sentAt)}, approved on {formatDateTime(app.approvedAt)}.</p> : null}
        </>
      ) : null}

      {notice ? <Notice {...notice} /> : null}

      <section aria-labelledby="track-h" className="space-y-2 border-t border-white/[0.08] pt-4">
        <h3 id="track-h" className="text-sm font-medium text-ink">
          Track this application
        </h3>
        <div className="flex flex-wrap gap-2">
          <label className="flex-1">
            <span className="sr-only">Application status</span>
            <select
              value={app.status}
              onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
              disabled={!!busy}
              className={clsx(fieldClass, "h-10")}
            >
              {APPLICATION_STATUSES.filter((s) => s.id !== "sent" || sent).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs text-fog">Notes</span>
          <textarea
            value={draft.notes ?? ""}
            onChange={(e) => update("notes", e.target.value)}
            rows={2}
            placeholder="Contact name, follow-up date…"
            className={fieldClass}
          />
        </label>
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby="send-title"
        className="glass-strong m-auto w-[min(640px,calc(100vw-2rem))] rounded-3xl p-0 text-ink backdrop:bg-night/70 backdrop:backdrop-blur-sm"
      >
        <div className="max-h-[85vh] space-y-4 overflow-y-auto p-6 scroll-quiet">
          <h2 id="send-title" className="font-display text-xl font-semibold">
            Approve this email before sending
          </h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-fog">From</dt>
              <dd>{gmail.email ?? "Your connected Gmail account"}</dd>
            </div>
            <div>
              <dt className="text-xs text-fog">To</dt>
              <dd className="font-medium">{app.recipientEmail}</dd>
            </div>
            <div>
              <dt className="text-xs text-fog">Subject</dt>
              <dd>{app.emailSubject}</dd>
            </div>
            <div>
              <dt className="text-xs text-fog">Message</dt>
              <dd className="glass-inset mt-1 whitespace-pre-wrap rounded-xl p-3 text-mist">{app.emailBody}</dd>
            </div>
            <div>
              <dt className="text-xs text-fog">Attachments</dt>
              <dd>Cover letter (PDF){app.attachCv ? " and your CV" : ""}</dd>
            </div>
          </dl>
          <label className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-sm">
            <input
              type="checkbox"
              checked={approved}
              onChange={(e) => setApproved(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--color-iris)]"
            />
            <span>I have reviewed this email and approve sending it from my Gmail account.</span>
          </label>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => dialogRef.current?.close()} disabled={busy === "send"}>
              Cancel
            </Button>
            <Button variant="primary" onClick={send} disabled={!approved || busy === "send"}>
              <Send className="size-4" aria-hidden />
              {busy === "send" ? "Sending…" : "Send now"}
            </Button>
          </div>
          {notice && busy !== "send" && notice.tone === "error" ? <Notice {...notice} /> : null}
        </div>
      </dialog>
    </div>
  );
}

function Notice({ tone, text }: { tone: "ok" | "warn" | "error"; text: string }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={clsx(
        "rounded-xl border px-3 py-2 text-sm",
        tone === "ok" && "border-ok/25 bg-ok/10 text-ok",
        tone === "warn" && "border-amber/30 bg-amber/10 text-amber",
        tone === "error" && "border-danger/30 bg-danger/10 text-danger",
      )}
    >
      {text}
    </p>
  );
}
