import { isOwner } from "@/lib/viewer";
import { AccessProvider } from "./AccessProvider";
export async function AccessBoundary({ children }: { children: React.ReactNode }) {
  const owner = await isOwner();
  return <AccessProvider owner={owner}>
    {!owner ? <div role="status" className="mb-4 rounded-2xl border border-iris/20 bg-iris/5 px-4 py-3 text-sm text-mist">Public access · Browse real offers freely. CV, applications, personal matching and account controls stay private.</div> : null}
    {children}
  </AccessProvider>;
}
