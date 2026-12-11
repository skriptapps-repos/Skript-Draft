"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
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
  locked?: boolean;
}

// Menu de navigation pour mobile : bouton « Menu » + panneau avec tous les liens et les boutons d'action
export default function MobileNav({ items, actions }: { items: MobileNavItem[]; actions: MobileNavAction[] }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [notice, setNotice] = useState("");
  const [leaving, setLeaving] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
    setNotice("");
  }, [pathname]);

  useEffect(() => {
    if (!notice) return;
    setLeaving(false);
    const a = setTimeout(() => setLeaving(true), 4200);
    const b = setTimeout(() => {
      setNotice("");
      setLeaving(false);
    }, 4500);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [notice]);

  // montage / démontage différé : laisse jouer l'animation de fermeture
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, 240);
    return () => clearTimeout(t);
  }, [open, mounted]);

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
      {mounted &&
        createPortal(
          <>
            <div className={`mnav-backdrop${closing ? " closing" : ""}`} onClick={() => setOpen(false)} />
            <div id="mnav-panel" className={`mnav-panel${closing ? " closing" : ""}`} role="dialog" aria-label="Navigation principale">
              <nav>
                <ul className="mnav-list">
                  {items.map((i, idx) => (
                    <li key={i.href} style={{ "--i": idx } as CSSProperties}>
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
              {notice && <p className={`mnav-notice${leaving ? " leaving" : ""}`} role="status">🔒 {notice}</p>}
              <div className="mnav-actions" style={{ "--i": items.length } as CSSProperties}>
                {actions.map((a) => a.locked ? (
                  <span key={a.href + a.label} className="top-btn mnav-action is-locked" aria-disabled="true">{a.label}</span>
                ) : (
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
