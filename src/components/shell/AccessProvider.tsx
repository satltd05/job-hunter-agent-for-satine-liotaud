"use client";
import { createContext, useContext } from "react";

const OwnerContext = createContext(false);
export function AccessProvider({ owner, children }: { owner: boolean; children: React.ReactNode }) {
  return <OwnerContext.Provider value={owner}>{children}</OwnerContext.Provider>;
}
export function OwnerOnly({ children }: { children: React.ReactNode }) {
  const owner = useContext(OwnerContext);
  return owner ? children : <p className="text-sm text-fog">Private workspace: this action is reserved for the owner. Public offers remain freely accessible.</p>;
}
