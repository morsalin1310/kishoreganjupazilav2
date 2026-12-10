import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminSessionToken,
} from "@/lib/adminAuth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionToken = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  const adminEmail = process.env.ADMIN_EMAIL;

  const isAuthenticated = await verifyAdminSessionToken(
    sessionToken,
    sessionSecret,
    adminEmail
  );

  const isLoginRoute =
    pathname === "/admin/login" || pathname.startsWith("/admin/login/");

  if (isLoginRoute) {
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  if (!isAuthenticated) {
    const response = NextResponse.redirect(new URL("/admin/login", request.url));
    if (sessionToken) {
      response.cookies.delete(ADMIN_SESSION_COOKIE);
    }
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};

