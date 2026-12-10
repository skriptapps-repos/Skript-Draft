"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

// Notification flottante : reste visible en haut de l'écran quelle que soit la position de la page (ancres, formulaires longs…)
export default function Flash({ ok, error }: { ok?: string; error?: string }) {
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setMounted(true);
    setHidden(false);
    const t = setTimeout(() => setHidden(true), error ? 12000 : 7000);
    return () => clearTimeout(t);
  }, [ok, error]);

  if (!mounted || hidden || (!ok && !error)) return null;
  return createPortal(
    <div className="ac-toasts">
      {ok && (
        <div className="ac-toast ok" role="status">
          <span>{ok.slice(0, 300)}</span>
          <button type="button" aria-label="Fermer" onClick={() => setHidden(true)}>×</button>
        </div>
      )}
      {error && (
        <div className="ac-toast err" role="alert">
          <span>{error.slice(0, 300)}</span>
          <button type="button" aria-label="Fermer" onClick={() => setHidden(true)}>×</button>
        </div>
      )}
    </div>,
    document.body,
  );
}
