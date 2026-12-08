import type { UserStats } from "@/lib/users";

const ITEMS: { key: keyof UserStats; label: string; emoji: string }[] = [
  { key: "bugs_resolved", label: "Bugs corrigés", emoji: "✅" },
  { key: "bugs_reported", label: "Bugs signalés", emoji: "🐞" },
  { key: "ideas_proposed", label: "Idées proposées", emoji: "💡" },
  { key: "ideas_accepted", label: "Idées acceptées", emoji: "👍" },
  { key: "ideas_completed", label: "Idées réalisées", emoji: "🚀" },
  { key: "votes_cast", label: "Votes sur des idées", emoji: "🗳️" },
  { key: "hearts_given", label: "Cœurs sur des actus", emoji: "💜" },
  { key: "help_posts", label: "Questions posées", emoji: "❓" },
  { key: "help_comments", label: "Réponses au forum", emoji: "💬" },
  { key: "help_solutions", label: "Solutions validées", emoji: "🎓" },
  { key: "news_posted", label: "Actus publiées", emoji: "📰" },
];

export default function StatsGrid({ stats, hideEmpty = false }: { stats: UserStats | null; hideEmpty?: boolean }) {
  if (!stats) return <p className="muted">Statistiques indisponibles.</p>;
  const items = ITEMS.filter((i) => !hideEmpty || Number(stats[i.key]) > 0);
  if (items.length === 0) return <p className="muted">Pas encore de statistiques.</p>;
  return (
    <div className="ac-stats-grid">
      {items.map((i) => (
        <div key={i.key} className="ac-stat">
          <b>{Number(stats[i.key])}</b>
          <span><span aria-hidden="true">{i.emoji}</span> {i.label}</span>
        </div>
      ))}
    </div>
  );
}
