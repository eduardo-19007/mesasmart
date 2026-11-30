import { NextResponse } from "next/server";
import { getDatabase } from "@/lib/server-db";
export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  try {
    const sql = getDatabase();
    const [ready] = await sql`select exists(select 1 from schema_migrations where name='database/008_operational_completion.sql') as migrated,
      exists(select 1 from restaurants where slug=${process.env.RESTAURANT_SLUG ?? "miraflores"}) as configured`;
    const configured = ["AUTH_SESSION_SECRET", "QR_SIGNING_SECRET"].every(n => (process.env[n]?.length ?? 0) >= 32);
    if (!ready.migrated || !ready.configured || !configured) throw new Error("Not ready");
    return NextResponse.json({ status: "ok", database: "ok", checkedAt: new Date().toISOString(), responseMs: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable", checkedAt: new Date().toISOString(), responseMs: Date.now() - started }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
