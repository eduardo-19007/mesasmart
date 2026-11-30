"use client";
import { useCallback, useEffect, useState } from "react";
import { orderStatuses, type Order } from "@/lib/orders";
import { StaffNavigation } from "./staff-navigation";
import { PaymentForm } from "./payment-form";

export function OrderHistory({ role }: { role: "ADMIN" | "WAITER" }) {
  const [orders, setOrders] = useState<Order[]>([]), [selected, setSelected] = useState<Order | null>(null);
  const [error, setError] = useState(""), [loading, setLoading] = useState(true), [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1), [search, setSearch] = useState(""), [table, setTable] = useState(""), [status, setStatus] = useState(""), [source, setSource] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [filters, setFilters] = useState({ search: "", table: "", status: "", source: "", from: "", to: "" });
  const params = new URLSearchParams({ ...filters, page: String(page) }).toString();
  const exportParams = new URLSearchParams({ search, table, status, source, from, to }).toString();
  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const response = await fetch("/api/orders?" + params, { cache: "no-store", signal });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setOrders(result.data); setHasMore(result.hasMore); setError("");
    } catch (cause) { if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "No se pudo consultar"); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [params]);
  // Synchronize filters with the server and cancel obsolete queries.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { const abort = new AbortController(); void load(abort.signal); return () => abort.abort(); }, [load]);
  const field = "rounded-md border border-[var(--line)] bg-white p-2";
  return <main className="mx-auto max-w-7xl p-5"><StaffNavigation role={role}/><h1 className="my-6 text-3xl font-bold">Historial de pedidos</h1>
    <form onSubmit={e => { e.preventDefault(); const next = { search, table, status, source, from, to }; if (params === new URLSearchParams({ ...next, page: "1" }).toString()) void load(); setPage(1); setFilters(next); setSelected(null); }} className="mb-5 flex flex-wrap items-end gap-3">
      <label>Pedido<input className={field + " block w-36"} placeholder="MS-1095" value={search} onChange={e => { setSearch(e.target.value); }}/></label>
      <label>Mesa<input className={field + " block w-24"} placeholder="M01" maxLength={3} value={table} onChange={e => { setTable(e.target.value.toUpperCase()); }}/></label>
      <label>Estado<select className={field + " block"} value={status} onChange={e => { setStatus(e.target.value); }}><option value="">Todos</option>{orderStatuses.map(s => <option key={s}>{s}</option>)}</select></label>
      <label>Datos<select className={field + " block"} value={source} onChange={e => { setSource(e.target.value); }}><option value="">Todos</option><option value="TEST">Prueba</option><option value="OPERATIONAL">Operación</option></select></label>
      <label>Desde<input type="date" className={field + " block"} value={from} onChange={e => { setFrom(e.target.value); }}/></label><label>Hasta<input type="date" className={field + " block"} value={to} onChange={e => { setTo(e.target.value); }}/></label>
      <button className={field}>Actualizar</button>{role === "ADMIN" && from && to && <a className={field} href={"/api/admin/orders/export?" + exportParams}>Exportar CSV</a>}
    </form>{role === "ADMIN" && (!from || !to) && <p className="mb-4 text-sm text-[var(--muted)]">Seleccione Desde y Hasta para habilitar la exportación CSV.</p>}
    {error && <p role="alert" className="my-4 text-[var(--coral)]">{error}</p>}{loading && <p role="status">Consultando pedidos...</p>}
    {!loading && !error && !orders.length && <p>No hay pedidos con estos filtros.</p>}
    <div className="overflow-x-auto"><table className="w-full min-w-[900px] border-collapse text-left"><caption className="sr-only">Pedidos del restaurante, página {page}</caption><thead><tr>{["Pedido", "Mesa", "Estado", "Registro (Lima)", "Total", "Cobro", "Detalle"].map(t => <th key={t} className="border-b p-3">{t}</th>)}</tr></thead><tbody>{orders.map(o => <tr key={o.id}><td className="border-b p-3">{o.id}</td><td className="border-b p-3">{o.table}</td><td className="border-b p-3">{o.status}</td><td className="border-b p-3">{new Date(o.createdAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}</td><td className="whitespace-nowrap border-b p-3">S/ {o.total.toFixed(2)}</td><td className="border-b p-3">{o.payment ? "Registrado" : "Sin registro"}</td><td className="border-b p-3"><button onClick={() => setSelected(o)} className="p-3 underline" aria-label={"Ver historial de " + o.id}>Ver</button></td></tr>)}</tbody></table></div>
    <nav aria-label="Páginas del historial" className="my-5 flex items-center gap-4"><button disabled={page === 1 || loading} onClick={() => setPage(page - 1)} className={field}>Anterior</button><span>Página {page}</span><button disabled={!hasMore || loading} onClick={() => setPage(page + 1)} className={field}>Siguiente</button></nav>
    {selected && <section aria-label={"Detalle de " + selected.id} className="mt-8 rounded-md border border-[var(--line)] bg-white p-5"><div className="flex justify-between gap-3"><h2 className="text-xl font-bold">{selected.id} · {selected.status}</h2><button onClick={() => setSelected(null)} className="underline">Ocultar detalle</button></div><p className="my-3">Origen: {selected.dataSource === "OPERATIONAL" ? "Operación" : "Prueba"}</p><ul>{selected.items.map(item => <li key={item.productId}>{item.quantity} × {item.name} · S/ {(item.quantity * item.unitPrice).toFixed(2)}</li>)}</ul><ol className="my-5" aria-label="Historial completo">{selected.history?.map((e, i) => <li key={i} className="border-b py-2">{e.status} · {new Date(e.occurredAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}{e.reason ? " · " + e.reason : ""}</li>)}</ol><PaymentForm order={selected} onSaved={() => { setSelected(null); void load(); }}/></section>}
  </main>;
}
