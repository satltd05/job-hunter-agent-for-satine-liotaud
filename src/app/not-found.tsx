import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="glass max-w-md rounded-3xl p-8">
        <h1 className="font-display text-2xl font-semibold text-ink">This page does not exist</h1>
        <p className="mt-2 text-sm text-fog">The offer may have been removed, for example when sample data was cleared.</p>
        <Link href="/" className="mt-5 inline-flex text-sm text-iris hover:underline">
          Back to the overview
        </Link>
      </div>
    </main>
  );
}
