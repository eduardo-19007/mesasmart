"use client";
import { useRef, useState } from "react";
import type { Order } from "@/lib/orders";

export function PaymentForm({ order, onSaved }: { order: Order; onSaved: () => void }) {
  const [method, setMethod] = useState("CASH"), [reference, setReference] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const locked = useRef(false);
  if (order.payment) return <p className="my-3 text-[var(--teal)]">Cobro presencial registrado: S/ {(order.payment.amountCents / 100).toFixed(2)} ({({ CASH: "Efectivo", CARD: "Tarjeta externa", TRANSFER: "Transferencia externa" })[order.payment.method]}).</p>;
  if (!["Entregado", "Cerrado"].includes(order.status)) return null;
  return <form onSubmit={async e => {
    e.preventDefault(); if (locked.current) return; locked.current = true; setBusy(true); setError("");
    try {
      const r = await fetch("/api/orders/" + order.id + "/payment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amountCents: Math.round(order.total * 100), method, reference }) });
      const result = await r.json(); if (!r.ok) throw new Error(result.error); onSaved();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "No se pudo registrar"); }
    finally { locked.current = false; setBusy(false); }
  }} className="my-4 space-y-3 border-t border-[var(--line)] pt-4"><p className="font-bold">Registrar cobro recibido · S/ {order.total.toFixed(2)}</p><p className="text-sm text-[var(--muted)]">Registre únicamente un cobro ya recibido. Esta operación no carga tarjetas ni emite comprobantes fiscales.</p><label className="block">Medio<select disabled={busy} value={method} onChange={e => setMethod(e.target.value)} className="ml-2 rounded border p-2"><option value="CASH">Efectivo</option><option value="CARD">Tarjeta externa</option><option value="TRANSFER">Transferencia externa</option></select></label><label className="block">Referencia opcional<input disabled={busy} value={reference} maxLength={80} onChange={e => setReference(e.target.value)} className="mt-1 block w-full rounded border p-2"/></label>{error && <p role="alert" className="text-[var(--coral)]">{error}</p>}<button disabled={busy} className="rounded-md border border-[var(--teal)] p-3 font-bold text-[var(--teal)]">{busy ? "Guardando..." : "Confirmar cobro recibido"}</button></form>;
}
