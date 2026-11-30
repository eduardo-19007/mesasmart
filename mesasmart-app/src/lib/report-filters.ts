import { ApiError } from "./api";
import { orderStatuses, type OrderStatus } from "./orders";
import { tableCodeRegex } from "./table-code";

export function reportFilters(params: URLSearchParams) {
  const from = params.get("from") || undefined, to = params.get("to") || undefined;
  const valid = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  if ((from && !valid(from)) || (to && !valid(to)) || (from && to && (from > to || Date.parse(to) - Date.parse(from) > 366 * 86400000))) throw new ApiError(400, "Use fechas válidas y un rango de hasta 366 días");
  const table = params.get("table") || undefined;
  const status = params.get("status") || undefined;
  const source = params.get("source") || undefined;
  const search = params.get("search")?.trim() || undefined;
  const page = Number(params.get("page") || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000 || (table && !tableCodeRegex.test(table)) || (status && !orderStatuses.includes(status as OrderStatus)) || (source && !["TEST", "OPERATIONAL"].includes(source)) || (search && !/^MS-\d{1,12}$/.test(search))) throw new ApiError(400, "Filtros de pedidos inválidos");
  return { from, to, table, states: status ? [status as OrderStatus] : undefined, source, search, page };
}

export function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+@\-\t\r]/.test(text.trimStart())) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
