import { Inter } from "next/font/google";
import Link from "next/link";
import "@/styles/app-ui.css";
import "@/styles/site.css";
import "@/styles/account.css";
import Topbar from "@/components/Topbar";
import AuthHashHandler from "@/components/AuthHashHandler";
import { getAllLogiciels } from "@/data/logiciels";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata = {
  title: { default: "Skript Draft — Hub & releases", template: "%s | Skript Draft" },
  description: "Skript Draft : le cahier numérique pour prendre et organiser ses cours, sur Windows. Téléchargements, notes de version et anciennes versions.",
};

// Applique le thème enregistré (ou celui du système) avant l'affichage, pour éviter tout flash
const themeInit = `try{var m=localStorage.getItem('skript-mode');if(!m&&matchMedia('(prefers-color-scheme: dark)').matches)m='dark';if(m)document.documentElement.dataset.mode=m}catch(e){}`;

export default function RootLayout({ children }) {
  const app = getAllLogiciels()[0];
  return (
    // data-anim="on" + data-anim-level (subtle | normal | lively) = le réglage d'animations de l'app
    <html lang="fr" className={inter.variable} data-bg="mesh" data-anim="on" data-anim-level="lively" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeInit }} /></head>
      <body>
        <AuthHashHandler />
        <div className="site">
          <Topbar />
          <main>{children}</main>
          <footer className="panel foot">
            <span>© 2026 Skript Draft</span>
            <nav>
              <Link href="/changelogs">Changelogs</Link>
              <Link href="/news">Actualités</Link>
              <Link href="/roadmap">Roadmap</Link>
              <Link href="/help">Aide</Link>
              <a href={app.releasesUrl} target="_blank" rel="noopener noreferrer">Releases</a>
              <Link href="/bug">Signaler un bug</Link>
            </nav>
          </footer>
        </div>
      </body>
    </html>
  );
}
