import { badgeById, badgeTier, fmtPct } from "@/lib/badges";

export default function BadgePill({ id, pct, showPct = true }: { id: string | null | undefined; pct?: number | null; showPct?: boolean }) {
  const b = badgeById(id);
  if (!b) return null;
  const tier = badgeTier(b.id, pct);
  return (
    <span className={`bd bd-${tier}`} title={b.condition}>
      <span aria-hidden="true">{b.emoji}</span> {b.label}
      {showPct && pct != null && <small>{fmtPct(pct)}</small>}
    </span>
  );
}
