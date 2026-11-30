import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const expected = process.env.APP_URL ? new URL(process.env.APP_URL).origin : request.nextUrl.origin;
    const allowedOrigins = new Set([expected]);
    // Local development uses the LAN URL for phones and loopback for the PC.
    // Production continues to trust only the configured application origin.
    if (process.env.NODE_ENV === "development") {
      const port = new URL(expected).port;
      const suffix = port ? `:${port}` : "";
      for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
        allowedOrigins.add(`http://${host}${suffix}`);
      }
    }
    if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && !allowedOrigins.has(origin))) {
      return NextResponse.json({ error: "Origen no autorizado" }, { status: 403 });
    }
  }
  const response = NextResponse.next();
  // Native POST forms need their Origin preserved for the CSRF check above.
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production" && process.env.APP_URL?.startsWith("https://")) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  if (request.nextUrl.pathname.startsWith("/api/")) response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
