import { Inter } from "next/font/google";
import Link from "next/link";
import { headers } from "next/headers";
import "@/styles/app-ui.css";
import "@/styles/site.css";
import "@/styles/account.css";
import Topbar from "@/components/Topbar";
import AuthHashHandler from "@/components/AuthHashHandler";
import BanScreen from "@/components/BanScreen";
import AnnouncementBar from "@/components/AnnouncementBar";
import { getActiveAnnouncements } from "@/lib/announcements";
import { fmtDateTime } from "@/lib/format";
import { SITE_VERSION } from "@/lib/site";
import { SkriptLogo } from "@/components/Logo";
import { logoutAction } from "@/app/actions";
import { isBanned } from "@/lib/act";
import { getCurrentProfile } from "@/lib/supabase";
import { getAllLogiciels } from "@/data/logiciels";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const viewport = { width: "device-width", initialScale: 1 };

export const metadata = {
  title: { default: "Skript Draft — Hub & releases", template: "%s | Skript Draft" },
  description: "Skript Draft : le cahier numérique pour prendre et organiser ses cours, sur Windows. Téléchargements, notes de version et anciennes versions.",
};

// Applique le thème enregistré (ou celui du système) avant l'affichage, pour éviter tout flash
const themeInit = `try{var m=localStorage.getItem('skript-mode');if(!m&&matchMedia('(prefers-color-scheme: dark)').matches)m='dark';if(m)document.documentElement.dataset.mode=m}catch(e){}`;

export default async function RootLayout({ children }) {
  const app = getAllLogiciels()[0];
  const profile = await getCurrentProfile();
  const banned = isBanned(profile);
  const announcements = (await getActiveAnnouncements()).map((a) => ({ id: a.id, title: a.title, message: a.message, level: a.level, endsLabel: fmtDateTime(a.ends_at) }));
  const path = (await headers()).get("x-pathname") || "";
  return (
    // data-anim="on" + data-anim-level (subtle | normal | lively) = le réglage d'animations de l'app
    <html lang="fr" className={inter.variable} data-bg="mesh" data-anim="on" data-anim-level="lively" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>
        <AuthHashHandler />
        <AnnouncementBar items={announcements} />
        {banned ? (
          // Compte banni : uniquement l'écran de bannissement (et la page de contestation)
          <div className="site">
            <header className="topbar">
              <span className="brand site-brand">
                <SkriptLogo className="brand-logo" />
                <span><span className="brand-name">Skript Draft</span></span>
              </span>
              <span className="spacer" />
              <form action={logoutAction}><button type="submit" className="top-btn">Se déconnecter</button></form>
            </header>
            <main>{path.startsWith("/appeal") ? children : <BanScreen profile={profile} />}</main>
          </div>
        ) : (
          <div className="site">
            <Topbar />
            <main>{children}</main>
            <footer className="panel foot">
              <span>© 2026 Skript Draft · Site v{SITE_VERSION}</span>
              <nav>
                <Link href="/changelogs">Changelogs</Link>
                <Link href="/news">Actualités</Link>
                <Link href="/roadmap">Idées et roadmap</Link>
                <Link href="/help">Aide</Link>
                <a href={app.releasesUrl} target="_blank" rel="noopener noreferrer">Releases</a>
                <Link href="/bug">Signaler un bug</Link>
              </nav>
            </footer>
          </div>
        )}
      </body>
    </html>
  );
}
