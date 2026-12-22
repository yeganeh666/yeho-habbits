import { NextResponse, type NextRequest } from "next/server";
export function middleware(req:NextRequest){
  if(!req.cookies.get("yeho_session")) return NextResponse.redirect(new URL("/login",req.url));
  return NextResponse.next();
}
export const config={matcher:["/","/habits/:path*","/todos/:path*","/friends/:path*","/stats/:path*","/settings/:path*","/pomodoro/:path*"]};
