// Envoi d'e-mails via l'API REST de Resend (fetch natif, aucune dépendance)

export function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

export function emailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#f4f4f7;padding:24px;font-family:Segoe UI,Arial,sans-serif;color:#1f2937">
  <div style="max-width:560px;margin:auto;background:#ffffff;border-radius:14px;padding:28px;border:1px solid #e5e7eb">
    <h2 style="margin:0 0 16px;font-size:20px;color:#7c3aed">${esc(title)}</h2>
    ${bodyHtml}
    <p style="margin:24px 0 0;font-size:12px;color:#9ca3af">Skript Draft · ${esc(siteUrl())}</p>
  </div></body></html>`;
}

export async function sendEmail(input: { to: string; subject: string; html: string; replyTo?: string }): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "RESEND_API_KEY manquante" };
  if (!input.to) return { ok: false, error: "Destinataire manquant" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.RESEND_FROM ?? "Skript Draft <onboarding@resend.dev>",
        to: [input.to],
        subject: input.subject,
        html: input.html,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${await res.text()}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erreur réseau" };
  }
}

/** Envoi groupé (API batch de Resend, 100 destinataires par appel) : un e-mail individuel par destinataire */
export async function sendBatchEmail(recipients: string[], subject: string, html: string): Promise<{ ok: boolean; sent: number; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, sent: 0, error: "RESEND_API_KEY manquante" };
  const list = Array.from(new Set(recipients.filter(Boolean)));
  if (list.length === 0) return { ok: true, sent: 0 };
  let sent = 0;
  for (let i = 0; i < list.length; i += 100) {
    const chunk = list.slice(i, i + 100);
    try {
      const res = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(chunk.map((to) => ({ from: process.env.RESEND_FROM ?? "Skript Draft <onboarding@resend.dev>", to: [to], subject, html }))),
        cache: "no-store",
      });
      if (!res.ok) return { ok: false, sent, error: `Resend ${res.status}: ${await res.text()}` };
      sent += chunk.length;
    } catch (e) {
      return { ok: false, sent, error: e instanceof Error ? e.message : "Erreur réseau" };
    }
  }
  return { ok: true, sent };
}
