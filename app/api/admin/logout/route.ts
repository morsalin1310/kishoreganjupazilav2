import { NextResponse } from "next/server";
import { getAdminCookieOptions } from "@/lib/adminAuth";

export async function POST(request: Request) {
  const response = NextResponse.json({ success: true });

  response.cookies.set({
    ...getAdminCookieOptions(request, 0),
    value: "",
  });

  return response;
}

