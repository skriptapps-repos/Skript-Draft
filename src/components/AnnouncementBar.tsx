"use client";
import { useEffect, useState } from "react";

export interface AnnouncementView {
  id: string;
  title: string;
  message: string;
  level: "low" | "medium" | "high";
  endsLabel: string;
}

const ICON = { low: "ℹ️", medium: "⚠️", high: "🚨" } as const;

// Annonces importantes, tout en haut de l'écran. Faible / modéré : masquables ; grave : toujours visible.
export default function AnnouncementBar({ items }: { items: AnnouncementView[] }) {
  const [dismissed, setDismissed] = useState<string[]>([]);

  useEffect(() => {
    try {
      setDismissed(JSON.parse(localStorage.getItem("skript-ann-dismissed") || "[]"));
    } catch {
      /* stockage indisponible */
    }
  }, []);

  const visible = items.filter((i) => i.level === "high" || !dismissed.includes(i.id));
  if (visible.length === 0) return null;

  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    try {
      localStorage.setItem("skript-ann-dismissed", JSON.stringify(next));
    } catch {
      /* stockage indisponible */
    }
  };

  return (
    <div className="ann-stack" role="region" aria-label="Annonces importantes">
      {visible.map((i) => (
        <div key={i.id} className={`ann ann-${i.level}`} role={i.level === "high" ? "alert" : "status"}>
          <span className="ann-icon" aria-hidden="true">{ICON[i.level]}</span>
          <div className="ann-text">
            {i.title && <b>{i.title} </b>}
            <span>{i.message}</span>
            <small> · jusqu’au {i.endsLabel}</small>
          </div>
          {i.level !== "high" && <button type="button" className="ann-x" aria-label="Masquer cette annonce" onClick={() => dismiss(i.id)}>×</button>}
        </div>
      ))}
    </div>
  );
}
