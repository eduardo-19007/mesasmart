import { NextResponse } from "next/server";
import { clearStaffSession } from "@/lib/staff-auth";

export async function POST() {
  await clearStaffSession();
  // Keep the public origin when running behind Render's reverse proxy.
  return new NextResponse(null, { status: 303, headers: { Location: "/login" } });
}
