import { cache } from "react";
import { CHANGELOG } from "@/data/changelog";
import { getAllLogiciels, getLogicielBySlug } from "@/data/logiciels";
import { getScreenshots } from "@/lib/screenshots";
import { rest, type Changelog } from "@/lib/supabase";

// Fusionne les versions écrites à la main (data/changelog.js) avec les versions stables publiées dans Supabase.
// Une version de Supabase qui porte le même numéro qu'une version statique la remplace.
const DB_APP_SLUG = "skript-draft";
const REPO = "https://github.com/Ridyx89/Skript-Draft";
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export interface LiveSection { kind: string; label: string; items: string[] }
export interface LiveVersion {
  version: string;
  nom: string;
  date: string;
  titre: string;
  sections: LiveSection[];
  releaseUrl: string | null;
  setup: { url: string; nom: string };
  portable: { url: string; nom: string } | null;
}

type StaticApp = NonNullable<ReturnType<typeof getLogicielBySlug>>;
export type LiveApp = Omit<StaticApp, "versions" | "version" | "dateVersion"> & {
  versions: LiveVersion[];
  version: string;
  dateVersion: string;
  screenshotsVersion: string;
  githubUrl: string;
};

const KINDS: [string, string][] = [["new", "Nouveautés"], ["changed", "Modifications"], ["fixed", "Corrections"]];

function norm(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function parseSections(content: string | null, title: string): LiveSection[] {
  const buckets: Record<string, string[]> = { new: [], changed: [], fixed: [] };
  let current = "new";
  for (const raw of (content ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("## ")) {
      const h = norm(line.slice(3));
      if (/^(nouveaut|new|ajout)/.test(h)) current = "new";
      else if (/^(correct|fix|bug)/.test(h)) current = "fixed";
      else current = "changed";
      continue;
    }
    buckets[current].push(line.replace(/^[-*•]\s+/, ""));
  }
  const sections = KINDS.map(([kind, label]) => ({ kind, label, items: buckets[kind] })).filter((s) => s.items.length > 0);
  return sections.length > 0 ? sections : [{ kind: "new", label: "Nouveautés", items: [title] }];
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "numeric", year: "numeric" }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const day = get("day");
  return `${day === 1 ? "1er" : day} ${MOIS[get("month") - 1]} ${get("year")}`;
}

function fromDb(c: Changelog): LiveVersion {
  const url = c.download_url ?? "";
  return {
    version: c.version,
    nom: "Skript Draft",
    date: formatDate(c.published_at),
    titre: c.title,
    sections: parseSections(c.content, c.title),
    releaseUrl: null,
    setup: { url, nom: url.split("/").pop() || `SkriptDraft-${c.version}.exe` },
    portable: c.portable_url ? { url: c.portable_url, nom: c.portable_url.split("/").pop() || `SkriptDraft-Portable-${c.version}.exe` } : null,
  };
}

function cmpVersion(a: string, b: string): number {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const fetchStable = cache(async (): Promise<Changelog[]> => {
  const r = await rest<Changelog[]>("/changelogs?channel=eq.stable&is_published=eq.true&order=published_at.desc&limit=200", { anon: true, revalidate: 60, tags: ["changelogs"] });
  return r.ok && r.data ? r.data : [];
});

export const getAppLive = cache(async (slug: string): Promise<LiveApp | null> => {
  const base = getLogicielBySlug(slug);
  if (!base) return null;

  const staticIso: Record<string, string> = Object.fromEntries(
    (CHANGELOG as { version: string; date: string }[]).map((e) => [e.version, e.date]),
  );
  const items: { when: number; v: LiveVersion }[] = (base.versions as LiveVersion[]).map((v) => ({
    when: Date.parse(staticIso[v.version] ?? "") || 0,
    v,
  }));

  if (slug === DB_APP_SLUG) {
    for (const c of await fetchStable()) {
      const i = items.findIndex((x) => x.v.version === c.version);
      if (i >= 0) items.splice(i, 1);
      items.push({ when: Date.parse(c.published_at) || 0, v: fromDb(c) });
    }
  }
  items.sort((a, b) => b.when - a.when || cmpVersion(b.v.version, a.v.version));

  const versions = items.map((x) => x.v);
  const shotsVersion = versions.find((v) => getScreenshots(v.version).length > 0)?.version ?? versions[0].version;
  return {
    ...base,
    versions,
    version: versions[0].version,
    dateVersion: versions[0].date,
    screenshotsVersion: shotsVersion,
    githubUrl: base.githubUrl ?? REPO,
  } as LiveApp;
});

export async function getAllAppsLive(): Promise<LiveApp[]> {
  const apps = await Promise.all(getAllLogiciels().map((a: { slug: string }) => getAppLive(a.slug)));
  return apps.filter((a): a is LiveApp => a !== null);
}

/** Numéros de version publiquement disponibles (site + Supabase) : liste du formulaire de bug */
export async function getPublicVersions(): Promise<string[]> {
  return (await getAppLive(DB_APP_SLUG))?.versions.map((v) => v.version) ?? [];
}

/** Numéros des versions bêta publiées (visibles seulement par un bêta-testeur ou un admin) */
export async function getBetaVersions(): Promise<string[]> {
  const r = await rest<{ version: string }[]>("/changelogs?select=version&channel=eq.beta&is_published=eq.true&order=published_at.desc&limit=100");
  return r.ok && r.data ? Array.from(new Set(r.data.map((x) => x.version))) : [];
}

/** Numéro de version stable qui remplace une bêta (même numéro ou supérieur), ou null. Ex. : bêta « 1.4.0 » et stable « 1.4.0 » publiée. */
export function betaSupersededBy(betaVersion: string, stableVersions: string[]): string | null {
  const base = /^\d+(?:\.\d+)*/.exec(betaVersion.trim().replace(/^v/i, ""))?.[0];
  if (!base) return null;
  const matches = stableVersions.filter((v) => {
    const sb = /^\d+(?:\.\d+)*/.exec(v.trim())?.[0];
    return !!sb && cmpVersion(sb, base) >= 0;
  });
  if (matches.length === 0) return null;
  return matches.find((v) => cmpVersion(v.replace(/[^\d.].*$/, ""), base) === 0) ?? matches[matches.length - 1];
}
