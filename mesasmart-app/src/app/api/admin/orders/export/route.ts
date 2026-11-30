import { getStaffSession } from "@/lib/staff-auth";
import { getOrderRepository } from "@/lib/server-order-repository";
import { apiError, ApiError } from "@/lib/api";
import { csvCell, reportFilters } from "@/lib/report-filters";

export async function GET(request: Request) {
  try {
    const actor = await getStaffSession();
    if (actor?.role !== "ADMIN") throw new ApiError(403, "No autorizado");
    const filters = reportFilters(new URL(request.url).searchParams);
    if (!filters.from || !filters.to) throw new ApiError(400, "Seleccione ambas fechas para exportar");
    const orders = await getOrderRepository().list({ ...filters, limit: 5001 });
    if (orders.length > 5000) throw new ApiError(400, "El periodo supera 5000 pedidos. Reduzca el rango");
    const rows: unknown[][] = [["pedido","mesa","origen_datos","estado","registro_utc","confirmado_utc","preparacion_utc","listo_utc","entregado_utc","cerrado_utc","minutos_estimados","total_pen","cobrado_pen","metodo_cobro"]];
    for (const o of orders) {
      const time = (state: string) => o.history?.find(e => e.status === state)?.occurredAt ?? "";
      rows.push([o.id,o.table,o.dataSource,o.status,o.createdAt,time("Confirmado"),time("En preparación"),time("Listo"),time("Entregado"),time("Cerrado"),o.estimate,o.total.toFixed(2),o.payment ? (o.payment.amountCents/100).toFixed(2) : "",o.payment?.method ?? ""]);
    }
    return new Response("\ufeff" + rows.map(row => row.map(csvCell).join(",")).join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="mesasmart-pedidos.csv"', "Cache-Control": "no-store" } });
  } catch (error) { return apiError(error); }
}
