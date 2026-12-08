"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export interface MobileNavItem {
  href: string;
  label: string;
  exact?: boolean;
  disabled?: boolean;
  notice?: string;
}
export interface MobileNavAction {
  href: string;
  label: string;
  kind?: "primary" | "admin" | "plain";
}

// Menu de navigation pour mobile : bouton « Menu » + panneau avec tous les liens et les boutons d'action
export default function MobileNav({ items, actions }: { items: MobileNavItem[]; actions: MobileNavAction[] }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
    setNotice("");
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const isActive = (i: MobileNavItem) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(i.href + "/"));

  return (
    <div className="mnav">
      <button type="button" className="mnav-btn" aria-expanded={open} aria-controls="mnav-panel" onClick={() => setOpen((o) => !o)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span>Menu</span>
      </button>
      {open &&
        createPortal(
          <>
            <div className="mnav-backdrop" onClick={() => setOpen(false)} />
            <div id="mnav-panel" className="mnav-panel" role="dialog" aria-label="Navigation principale">
              <nav>
                <ul className="mnav-list">
                  {items.map((i) => (
                    <li key={i.href}>
                      {i.disabled ? (
                        <button type="button" className="mnav-link is-disabled" aria-disabled="true" onClick={() => setNotice(i.notice || "Indisponible pour le moment.")}>
                          {i.label} <span className="rb-dot-inline" aria-hidden="true" />
                        </button>
                      ) : (
                        <Link href={i.href} className={`mnav-link${isActive(i) ? " on" : ""}`} aria-current={isActive(i) ? "page" : undefined}>
                          {i.label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
              {notice && <p className="mnav-notice" role="status">🔒 {notice}</p>}
              <div className="mnav-actions">
                {actions.map((a) => (
                  <Link key={a.href + a.label} href={a.href} className={`top-btn mnav-action${a.kind === "primary" ? " ai-top-btn" : ""}${a.kind === "admin" ? " admin-flow" : ""}`}>
                    {a.label}
                  </Link>
                ))}
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
