import { NextResponse } from "next/server";
import { setSessionCookies, supabaseFetch } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Ouvre la session à partir des jetons du lien « mot de passe oublié » (lus dans le # de l'URL par le navigateur)
export async function POST(request: Request) {
  let body: { access_token?: string; refresh_token?: string; expires_in?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const { access_token, refresh_token, expires_in } = body;
  if (!access_token || !refresh_token) return NextResponse.json({ ok: false }, { status: 400 });

  // On vérifie que le jeton est bien valide avant de le stocker
  const check = await supabaseFetch<{ id: string }>("/auth/v1/user", { token: access_token });
  if (!check.ok || !check.data?.id) return NextResponse.json({ ok: false }, { status: 401 });

  await setSessionCookies({ access_token, refresh_token, expires_in: expires_in ?? 3600 });
  return NextResponse.json({ ok: true });
}
