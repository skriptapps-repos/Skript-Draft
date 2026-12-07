import Link from "next/link";
import { SkriptLogo } from "./Logo";
import TabBar from "./TabBar";
import LatestDownloadButton from "./LatestDownloadButton";
import { getAllLogiciels } from "@/data/logiciels";
import { getCurrentProfile } from "@/lib/supabase";

export default async function Topbar() {
  const apps = getAllLogiciels();
  const profile = await getCurrentProfile();
  const isBeta = profile?.role === "beta" || profile?.role === "admin";
  const items = [
    { href: "/", label: "Accueil", exact: true },
    ...apps.map((a) => ({ href: `/${a.slug}`, label: a.nom })),
    { href: "/changelogs", label: "Changelogs" },
    { href: "/news", label: "Actus" },
    { href: "/roadmap", label: "Roadmap" },
    { href: "/help", label: "Aide" },
    { href: "/beta", label: "Bêtas", disabled: !isBeta, notice: profile ? "Zone réservée aux bêta-testeurs. Postule depuis ton profil pour y accéder." : "Zone réservée aux bêta-testeurs. Connecte-toi puis postule depuis ton profil." },
  ];
  return (
    <header className="topbar">
      <Link href="/" className="brand site-brand">
        <SkriptLogo className="brand-logo" />
        <span>
          <span className="brand-name">Skript Draft</span>
          <span className="brand-sub">Hub &amp; releases</span>
        </span>
      </Link>
      <div className="rb-tab-host"><TabBar items={items} label="Navigation principale" /></div>
      <span className="spacer" />
      {profile && (profile.role === "admin" || profile.role === "moderator") && (
        <Link href="/admin" className="top-btn admin-flow">{profile.role === "admin" ? "Admin" : "Modération"}</Link>
      )}
      {profile ? (
        <Link href="/dashboard" className="top-btn">Profil</Link>
      ) : (
        <Link href="/login" className="top-btn">Connexion</Link>
      )}
      <LatestDownloadButton fallbackHref={`/${apps[0].slug}/download`} />
    </header>
  );
}
