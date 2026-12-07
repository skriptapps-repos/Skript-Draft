"use client";
import { useEffect, useState } from "react";

// Lit les jetons du lien de réinitialisation (dans le « # ») et ouvre la session côté serveur
export default function RecoveryBridge() {
  const [msg, setMsg] = useState("Vérification du lien…");
  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const access = params.get("access_token");
    const refresh = params.get("refresh_token");
    const expires = Number(params.get("expires_in") ?? "3600");
    if (!access || !refresh) {
      setMsg("Lien invalide ou expiré.");
      return;
    }
    fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: access, refresh_token: refresh, expires_in: expires }),
    })
      .then((r) => {
        if (r.ok) window.location.replace("/reset-password");
        else setMsg("Lien expiré ou déjà utilisé. Redemande un e-mail de réinitialisation.");
      })
      .catch(() => setMsg("Erreur réseau. Réessaie."));
  }, []);
  return <p className="ac-alert ok" role="status">{msg}</p>;
}
