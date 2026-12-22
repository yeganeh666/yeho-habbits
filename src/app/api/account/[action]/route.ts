import {currentUser,pool,cookieName,digest} from "@/lib/supabase-server";
import {NextResponse} from "next/server";
import {cookies} from "next/headers";
import {randomBytes} from "node:crypto";
import bcrypt from "bcryptjs";
export const dynamic="force-dynamic";
const result=(user:unknown,error:string|null=null)=>NextResponse.json({data:{user,session:user?{user}:null},error:error?{message:error}:null},{headers:{"Cache-Control":"private, no-store"}});
export async function GET(_:Request,{params}:{params:{action:string}}) {
  return params.action==="session"?result(await currentUser()):new Response(null,{status:404});
}
export async function POST(req:Request,{params}:{params:{action:string}}) {
  if(req.headers.get("origin")!==process.env.APP_URL) return new Response(null,{status:403});
  if(params.action==="logout"){
    const token=cookies().get(cookieName)?.value;
    if(token) await pool.query("delete from auth.sessions where digest=$1",[digest(token)]);
    cookies().delete(cookieName); return result(null);
  }
  if(params.action!=="login") return result(null,"ثبت‌نام عمومی فعلاً بسته است.");
  const body=await req.json();
  if(typeof body.email!=="string"||typeof body.password!=="string"||body.password.length>256) return result(null,"invalid credentials");
  const {rows}=await pool.query("select id,email,encrypted_password,email_confirmed_at from auth.users where lower(email)=lower($1)",[body.email.trim()]);
  const user=rows[0];
  if(!user?.encrypted_password || !await bcrypt.compare(body.password,user.encrypted_password)) return result(null,"invalid credentials");
  if(!user.email_confirmed_at) return result(null,"email not confirmed");
  const token=randomBytes(32).toString("hex");
  await pool.query("insert into auth.sessions(digest,user_id,expires_at) values($1,$2,now()+interval '30 days')",[digest(token),user.id]);
  cookies().set(cookieName,token,{httpOnly:true,secure:process.env.APP_URL?.startsWith("https:"),sameSite:"lax",path:"/",maxAge:2592000});
  return result({id:user.id,email:user.email});
}
