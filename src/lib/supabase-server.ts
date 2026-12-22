import { Pool } from "pg";
import { cookies } from "next/headers";
import { createHash, createHmac } from "node:crypto";
import { PostgrestClient } from "@supabase/postgrest-js";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
export const cookieName = "yeho_session";
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export async function currentUser(): Promise<{id:string;email:string}|null> {
  const token = cookies().get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const result = await pool.query("select u.id,u.email from auth.sessions s join auth.users u on u.id=s.user_id where s.digest=$1 and s.expires_at>now()", [digest(token)]);
  return result.rows[0] ?? null;
}
export async function dataHeaders() {
  const user = await currentUser();
  if (!user) return null;
  const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  const payload = encode({alg:"HS256",typ:"JWT"})+"."+encode({role:"yeho_member",sub:user.id,email:user.email,exp:Math.floor(Date.now()/1000)+60});
  const signature = createHmac("sha256",process.env.STORE_SECRET!).update(payload).digest("base64url");
  return {Authorization:"Bearer "+payload+"."+signature};
}
export function serverClient() {
  return new PostgrestClient(process.env.STORE_URL!, {fetch: async (url, init) => {
    const auth = await dataHeaders();
    if (!auth) return new Response(null,{status:401});
    const headers = new Headers(init?.headers);
    headers.set("Authorization",auth.Authorization);
    return fetch(url,{...init,headers,cache:"no-store"});
  }});
}
