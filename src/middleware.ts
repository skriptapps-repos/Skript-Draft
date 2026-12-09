import { NextRequest, NextResponse } from "next/server";

// 1) Rafraîchit la session Supabase (cookies sb-access-token / sb-refresh-token) avant le rendu des pages.
//    Un Server Component ne peut pas écrire de cookies : sans ce fichier, le refresh token (à usage unique)
//    serait consommé sans jamais être enregistré.
// 2) Transmet le chemin demandé (x-pathname) au layout, qui en a besoin pour l'écran de bannissement.
function cleanUrl(raw: string): string {
  try {
    return new URL(raw.trim().replace(/^["']|["']$/g, "")).origin;
  } catch {
    return "";
  }
}
const URL_ = cleanUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
const ANON = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim().replace(/^["']|["']$/g, "");
const ACCESS = "sb-access-token";
const REFRESH = "sb-refresh-token";

function isFresh(token: string): boolean {
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const exp = Number(JSON.parse(atob(b64)).exp) || 0;
    return exp * 1000 > Date.now() + 60_000;
  } catch {
    return false;
  }
}

function forward(req: NextRequest): Headers {
  const h = new Headers(req.headers);
  h.set("x-pathname", req.nextUrl.pathname);
  return h;
}

export async function middleware(req: NextRequest) {
  const access = req.cookies.get(ACCESS)?.value;
  const refresh = req.cookies.get(REFRESH)?.value;
  if (!refresh || !URL_ || !ANON) return NextResponse.next({ request: { headers: forward(req) } });
  if (access && isFresh(access)) return NextResponse.next({ request: { headers: forward(req) } });

  const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

  try {
    const r = await fetch(`${URL_}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refresh }),
    });
    if (!r.ok) throw new Error("refresh refusé");
    const j = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!j.access_token || !j.refresh_token) throw new Error("réponse invalide");

    // La suite du rendu voit les nouveaux cookies...
    req.cookies.set(ACCESS, j.access_token);
    req.cookies.set(REFRESH, j.refresh_token);
    const res = NextResponse.next({ request: { headers: forward(req) } });
    // ...et le navigateur les enregistre.
    res.cookies.set(ACCESS, j.access_token, { ...base, maxAge: Math.max(60, j.expires_in ?? 3600) });
    res.cookies.set(REFRESH, j.refresh_token, { ...base, maxAge: 60 * 60 * 24 * 30 });
    return res;
  } catch {
    req.cookies.delete(ACCESS);
    req.cookies.delete(REFRESH);
    const res = NextResponse.next({ request: { headers: forward(req) } });
    res.cookies.delete(ACCESS);
    res.cookies.delete(REFRESH);
    return res;
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|screenshots|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
