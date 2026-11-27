"use client";

import clsx from "clsx";
import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui";

export function CvUpload({ hasCv }: { hasCv: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "ok" | "error"; lines: string[] } | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/cv", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status})`);
      setResult({
        tone: "ok",
        lines: [
          `${file.name} analysed with ${data.cv.method === "gemini" ? "Gemini" : "the keyword heuristic"}.`,
          data.rescoring ? `${data.rescoring} existing scores were reset and are being recomputed in the background.` : "Offers will now be scored against this CV.",
          ...(data.warnings ?? []),
        ],
      });
      router.refresh();
    } catch (e) {
      setResult({ tone: "error", lines: [(e as Error).message] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void upload(f);
        }}
        className={clsx(
          "flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center transition-colors",
          drag ? "border-fit-hi/60 bg-fit-hi/[0.06]" : "border-white/15 bg-white/[0.02]",
        )}
      >
        <Upload className="size-6 text-fit-hi" aria-hidden />
        <p className="text-sm text-mist">
          Drop your CV here, PDF or Word (.docx), up to 4 MB
        </p>
        <Button variant={hasCv ? "secondary" : "primary"} onClick={() => inputRef.current?.click()} disabled={busy}>
          {busy ? "Analysing your CV…" : hasCv ? "Replace CV" : "Choose a file"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </div>
      {result ? (
        <div
          role={result.tone === "error" ? "alert" : "status"}
          className={clsx(
            "space-y-1 rounded-xl border px-3 py-2 text-sm",
            result.tone === "ok" ? "border-ok/25 bg-ok/10 text-ok" : "border-danger/30 bg-danger/10 text-danger",
          )}
        >
          {result.lines.map((l) => (
            <p key={l}>{l}</p>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-dim">
        Your CV is stored only in your own database and sent to Gemini for analysis when Gemini is configured.
      </p>
    </div>
  );
}
