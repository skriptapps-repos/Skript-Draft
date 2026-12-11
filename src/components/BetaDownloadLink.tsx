"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

// Téléchargement d'une version bêta : fenêtre d'avertissement avant de lancer le téléchargement
export default function BetaDownloadLink({ href, className = "btn", locked = false, children }: { href: string; className?: string; locked?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);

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

  if (locked) {
    return (
      <span className={`${className} is-locked`} aria-disabled="true" title="Temporairement indisponible">
        {children}
      </span>
    );
  }

  return (
    <>
      <a
        href={href}
        className={className}
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </a>
      {open &&
        createPortal(
          <div className="ac-modal-backdrop" onClick={() => setOpen(false)}>
            <div className="ac-modal" role="alertdialog" aria-modal="true" aria-labelledby="beta-warn-title" onClick={(e) => e.stopPropagation()}>
              <div className="ac-modal-icon" aria-hidden="true">⚠️</div>
              <h3 id="beta-warn-title">Version bêta</h3>
              <p>Version non stable, risque de perte de données, ce n’est pas notre responsabilité.</p>
              <div className="ac-modal-actions">
                <button type="button" className="btn" onClick={() => setOpen(false)} autoFocus>Annuler</button>
                <a className="btn btn-primary" href={href} rel="noopener noreferrer" onClick={() => setOpen(false)}>Télécharger quand même</a>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
