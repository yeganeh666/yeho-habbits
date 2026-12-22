import { dataHeaders } from "@/lib/supabase-server";
export const dynamic = "force-dynamic";
const resources = new Set(["habits","goals","todos","habit_targets","habit_logs","friendships","user_settings","rpc/friend_board"]);
async function handle(req:Request, {params}:{params:{path:string[]}}) {
  const resource=params.path.join("/");
  if (!resources.has(resource)) return new Response(null,{status:404});
  if (req.method!=="GET" && req.headers.get("origin")!==process.env.APP_URL) return new Response(null,{status:403});
  const auth=await dataHeaders();
  if (!auth) return new Response(null,{status:401});
  const headers=new Headers(auth);
  for(const name of ["accept","content-type","prefer","range","range-unit"]) {
    const value=req.headers.get(name);
    if(value) headers.set(name,value);
  }
  const url=new URL(resource, process.env.STORE_URL+"/");
  url.search=new URL(req.url).search;
  const upstream=await fetch(url,{method:req.method,headers,body:req.method==="GET"?undefined:await req.text(),cache:"no-store",redirect:"error"});
  const out=new Headers({"Cache-Control":"private, no-store"});
  for(const name of ["content-type","content-range"]) {
    const value=upstream.headers.get(name);
    if(value) out.set(name,value);
  }
  return new Response(upstream.body,{status:upstream.status,headers:out});
}
export {handle as GET,handle as POST,handle as PATCH,handle as DELETE};
