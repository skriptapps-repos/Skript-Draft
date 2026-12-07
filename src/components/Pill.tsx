import type { ReactNode } from "react";

export type Tone = "neutral" | "ok" | "warn" | "err" | "info" | "violet";

export default function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`ac-pill ${tone}`}>{children}</span>;
}

export const bugTone = { open: "err", in_progress: "warn", resolved: "ok", closed: "neutral" } as const;
export const severityTone = { low: "neutral", normal: "info", critical: "err" } as const;
export const featureTone = { under_review: "neutral", planned: "info", in_progress: "warn", completed: "ok", declined: "err" } as const;
export const roleTone = { user: "neutral", beta: "violet", moderator: "info", admin: "err" } as const;
