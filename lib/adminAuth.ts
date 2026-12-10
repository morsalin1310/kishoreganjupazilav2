export const ADMIN_SESSION_COOKIE = "kusd_admin_session";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 24; // 24 hours in seconds

interface AdminSessionPayload {
  email: string;
  role: "admin";
  iat: number;
  exp: number;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (base64Url.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

/**
 * Creates an HMAC-SHA256 signed session token containing the admin identity and 24h expiration.
 */
export async function createAdminSessionToken(
  email: string,
  secret: string,
  maxAgeSeconds: number = ADMIN_SESSION_MAX_AGE
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: AdminSessionPayload = {
    email: email.trim().toLowerCase(),
    role: "admin",
    iat: now,
    exp: now + maxAgeSeconds,
  };

  const encodedPayload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify(payload))
  );
  const key = await importHmacKey(secret);
  const signatureBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  const encodedSignature = bytesToBase64Url(new Uint8Array(signatureBuffer));

  return `${encodedPayload}.${encodedSignature}`;
}

/**
 * Verifies the HMAC-SHA256 signature, expiration, and admin identity of a session token.
 * Safe for both Edge Runtime (middleware) and Node.js API routes.
 */
export async function verifyAdminSessionToken(
  token: string | undefined,
  secret: string | undefined,
  expectedEmail?: string
): Promise<boolean> {
  if (!token || !secret) return false;

  const parts = token.split(".");
  if (parts.length !== 2) return false;

  const [encodedPayload, encodedSignature] = parts;
  if (!encodedPayload || !encodedSignature) return false;

  try {
    const key = await importHmacKey(secret);
    const signatureBytes = base64UrlToBytes(encodedSignature);
    // Ensure a tightly backed ArrayBuffer for crypto.subtle.verify
    const signatureCopy = new Uint8Array(signatureBytes.length);
    signatureCopy.set(signatureBytes);

    const isValidSignature = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureCopy,
      textEncoder.encode(encodedPayload)
    );

    if (!isValidSignature) return false;

    const payloadJson = textDecoder.decode(base64UrlToBytes(encodedPayload));
    const payload = JSON.parse(payloadJson) as Partial<AdminSessionPayload>;

    if (payload.role !== "admin") return false;
    if (typeof payload.exp !== "number" || payload.exp <= Math.floor(Date.now() / 1000)) {
      return false;
    }

    if (
      expectedEmail &&
      payload.email?.toLowerCase() !== expectedEmail.trim().toLowerCase()
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Constant-time string comparison helper to reduce timing side-channels on credential checks.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;

  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }

  return diff === 0;
}

/**
 * Returns consistent cookie options for the admin session cookie.
 * Uses Secure flag when served over HTTPS (or behind an HTTPS proxy).
 */
export function getAdminCookieOptions(
  request: Request,
  maxAge: number = ADMIN_SESSION_MAX_AGE
) {
  let isHttps = false;
  try {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    isHttps =
      forwardedProto?.split(",")[0]?.trim() === "https" ||
      new URL(request.url).protocol === "https:";
  } catch {
    isHttps = process.env.NODE_ENV === "production";
  }

  return {
    name: ADMIN_SESSION_COOKIE,
    httpOnly: true,
    secure: isHttps,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

/**
 * Extracts and verifies the admin session cookie from any Request (API Route / Server Handler).
 */
export async function isAdminRequestAuthenticated(
  request: Request
): Promise<boolean> {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${ADMIN_SESSION_COOKIE}=([^;]+)`)
  );
  const rawToken = match ? decodeURIComponent(match[1]) : undefined;

  return verifyAdminSessionToken(
    rawToken,
    process.env.ADMIN_SESSION_SECRET,
    process.env.ADMIN_EMAIL
  );
}
