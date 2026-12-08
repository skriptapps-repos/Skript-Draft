import Link from "next/link";
import { SkriptLogo } from "./Logo";
import TabBar from "./TabBar";
import MobileNav from "./MobileNav";
import LatestDownloadButton from "./LatestDownloadButton";
import { getAllLogiciels } from "@/data/logiciels";
import { getAppLive } from "@/lib/app-data";
import { getCurrentProfile } from "@/lib/supabase";

export default async function Topbar() {
  const apps = getAllLogiciels();
  const [profile, app] = await Promise.all([getCurrentProfile(), getAppLive(apps[0].slug)]);
  const isBeta = profile?.role === "beta" || profile?.role === "admin";
  const isStaff = profile?.role === "admin" || profile?.role === "moderator";
  const items = [
    { href: "/", label: "Accueil", exact: true },
    ...apps.map((a) => ({ href: `/${a.slug}`, label: a.nom })),
    { href: "/changelogs", label: "Changelogs" },
    { href: "/news", label: "Actus" },
    { href: "/roadmap", label: "Roadmap" },
    { href: "/help", label: "Aide" },
    { href: "/beta", label: "Bêtas", disabled: !isBeta, notice: profile ? "Zone réservée aux bêta-testeurs. Postule depuis ton profil pour y accéder." : "Zone réservée aux bêta-testeurs. Connecte-toi puis postule depuis ton profil." },
  ];
  const adminLabel = profile?.role === "admin" ? "Admin" : "Modération";
  const actions = [
    ...(isStaff ? [{ href: "/admin", label: adminLabel, kind: "admin" }] : []),
    profile ? { href: "/dashboard", label: "Profil", kind: "plain" } : { href: "/login", label: "Connexion", kind: "plain" },
    { href: `/${apps[0].slug}/download`, label: app ? `Télécharger la v${app.version}` : "Télécharger", kind: "primary" },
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
      <div className="nav-actions">
        {isStaff && <Link href="/admin" className="top-btn admin-flow">{adminLabel}</Link>}
        {profile ? <Link href="/dashboard" className="top-btn">Profil</Link> : <Link href="/login" className="top-btn">Connexion</Link>}
        <LatestDownloadButton slug={apps[0].slug} />
      </div>
      <MobileNav items={items} actions={actions} />
    </header>
  );
}
