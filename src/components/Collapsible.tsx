"use client";
import { useState, type ReactNode } from "react";

// Panneau repliable : glissement fluide + rotation de la flèche
export default function Collapsible({ label = "Lire la suite", closeLabel = "Réduire", children }: { label?: string; closeLabel?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className="ac-coll-btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? closeLabel : label}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      <div className={`ac-collapse${open ? " open" : ""}`} aria-hidden={!open}>
        <div>{children}</div>
      </div>
    </div>
  );
}
