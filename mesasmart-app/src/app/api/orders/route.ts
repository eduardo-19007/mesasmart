import { enforceRateLimit } from "@/lib/rate-limit";
import { NextResponse } from "next/server";
import { getOrderRepository } from "@/lib/server-order-repository";
import { createOrderSchema } from "@/lib/validation";
import { validTableSession } from "@/lib/table-sessions";
import { isAuthorized } from "@/lib/staff-auth";
import { reportFilters } from "@/lib/report-filters";
import { apiError, readJson } from "@/lib/api";

export async function GET(request: Request) {
  try {
    if (!await isAuthorized(["ADMIN", "KITCHEN", "WAITER"])) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    const params = new URL(request.url).searchParams;
    const filters = reportFilters(params);
    const active = params.get("scope") === "service";
    const limit = active ? 1000 : 50;
    const data = await getOrderRepository().list({ ...filters, states: active ? ["Listo", "Entregado"] : filters.states, limit: limit + 1, offset: active ? 0 : (filters.page - 1) * limit });
    return NextResponse.json({ data: data.slice(0, limit), page: filters.page, hasMore: data.length > limit });
  } catch (error) { return apiError(error); }
}
export async function POST(request: Request) {
  try {
    const parsed = createOrderSchema.safeParse(await readJson(request));
    if (!parsed.success) return NextResponse.json({ error: "Pedido inválido", details: parsed.error.flatten() }, { status: 400 });
    // Closed sessions may replay a committed request, never create a new order.
    const session = await validTableSession(request.headers.get("X-Table-Token") ?? undefined, parsed.data.table, true);
    if (!session) return NextResponse.json({ error: "La sesión de mesa no es válida o venció" }, { status: 401 });
    await enforceRateLimit("orders:" + session.id, 120, 60);
    return NextResponse.json({ data: await getOrderRepository().create({ ...parsed.data, sessionId: session.id }) }, { status: 201 });
  } catch (error) { return apiError(error); }
}
