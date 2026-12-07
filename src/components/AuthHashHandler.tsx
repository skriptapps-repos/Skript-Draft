"use client";
import { useEffect } from "react";

// Le lien « mot de passe oublié » par défaut de Supabase arrive sur le site avec les jetons dans le « # » de l'URL
// (illisible côté serveur) : on redirige vers la page dédiée, qui sait les lire.
export default function AuthHashHandler() {
  useEffect(() => {
    const h = window.location.hash;
    if (h.includes("access_token=") && h.includes("type=recovery") && window.location.pathname !== "/reset-password") {
      window.location.replace("/reset-password" + h);
    }
  }, []);
  return null;
}
