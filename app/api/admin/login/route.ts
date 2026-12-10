import { NextResponse } from "next/server";
import {
  constantTimeEqual,
  createAdminSessionToken,
  getAdminCookieOptions,
} from "@/lib/adminAuth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    let body: { email?: unknown; password?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "অনুরোধের তথ্য সঠিক নয়।" },
        { status: 400 }
      );
    }

    const email = typeof body.email === "string" ? body.email.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    const adminEmail = process.env.ADMIN_EMAIL?.trim() || "";
    const adminPassword = process.env.ADMIN_PASSWORD || "";
    const sessionSecret = process.env.ADMIN_SESSION_SECRET || "";

    if (!adminEmail || !adminPassword || !sessionSecret) {
      console.error("Admin authentication environment variables are not configured.");
      return NextResponse.json(
        { success: false, message: "সার্ভার কনফিগারেশন ত্রুটি হয়েছে।" },
        { status: 500 }
      );
    }

    const emailMatches = constantTimeEqual(
      email.toLowerCase(),
      adminEmail.toLowerCase()
    );
    const passwordMatches = constantTimeEqual(password, adminPassword);

    if (!email || !password || !emailMatches || !passwordMatches) {
      return NextResponse.json(
        { success: false, message: "ভুল ইমেইল অথবা পাসওয়ার্ড দেওয়া হয়েছে!" },
        { status: 401 }
      );
    }

    const token = await createAdminSessionToken(adminEmail, sessionSecret);
    const response = NextResponse.json({ success: true });

    response.cookies.set({
      ...getAdminCookieOptions(request),
      value: token,
    });

    return response;
  } catch (error) {
    console.error("Admin login error:", error);
    return NextResponse.json(
      { success: false, message: "লগইন প্রক্রিয়ায় ত্রুটি ঘটেছে।" },
      { status: 500 }
    );
  }
}

