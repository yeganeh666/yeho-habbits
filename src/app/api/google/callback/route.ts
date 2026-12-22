import { NextResponse, type NextRequest } from "next/server";
import { currentUser,pool,serverClient } from "@/lib/supabase-server";
import { oauthClient } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin || process.env.APP_URL || "http://localhost:3000";
  const back = (q: string) => NextResponse.redirect(new URL(`/settings?${q}`, origin));
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const [cookieState, userId] = (req.cookies.get("g_state")?.value ?? "").split(".");
  if (!code || !state || state !== cookieState || !userId) return back("google=error");
  try {
    const c = oauthClient();
    const { tokens } = await c.getToken(code);
    if (!tokens.refresh_token) return back("google=norefresh");
    c.setCredentials(tokens);
    const info = tokens.id_token ? JSON.parse(Buffer.from(tokens.id_token.split(".")[1], "base64").toString()) : {};
    if ((await currentUser())?.id !== userId) return back("google=error");
    await pool.query("insert into google_tokens(user_id,refresh_token) values($1,$2) on conflict(user_id) do update set refresh_token=excluded.refresh_token,updated_at=now()",[userId,tokens.refresh_token]);
    await serverClient().from("user_settings").upsert({ user_id:userId, google_email:info.email ?? null });
    const res = back("google=ok");
    res.cookies.delete("g_state");
    return res;
  } catch {
    return back("google=error");
  }
}
