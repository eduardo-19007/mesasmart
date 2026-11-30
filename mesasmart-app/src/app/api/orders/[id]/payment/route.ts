import { NextResponse } from "next/server";
import { z } from "zod";
import { getStaffSession } from "@/lib/staff-auth";
import { getDatabase } from "@/lib/server-db";
import { apiError, ApiError, readJson } from "@/lib/api";

const schema = z.object({ amountCents: z.number().int().min(0).max(2147483647), method: z.enum(["CASH", "CARD", "TRANSFER"]), reference: z.string().trim().max(80).default("") });
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const actor = await getStaffSession();
    if (!actor || !["ADMIN", "WAITER"].includes(actor.role)) throw new ApiError(403, "No autorizado para registrar cobros");
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) throw new ApiError(400, "Cobro inválido");
    const { id } = await context.params;
    const data = await getDatabase().begin(async tx => {
      const [order] = await tx`select id, status, subtotal_cents from orders where public_code=${id} and restaurant_id=${actor.restaurantId} for update`;
      if (!order) throw new ApiError(404, "Pedido no encontrado");
      if (!["DELIVERED", "CLOSED"].includes(order.status)) throw new ApiError(409, "El cobro se registra después de la entrega");
      if (order.subtotal_cents !== parsed.data.amountCents) throw new ApiError(409, "El importe debe coincidir con el total del pedido");
      const [prior] = await tx`select amount_cents, method, reference, recorded_at from order_payments where order_id=${order.id}`;
      if (prior) {
        if (prior.amount_cents !== parsed.data.amountCents || prior.method !== parsed.data.method || prior.reference !== parsed.data.reference) throw new ApiError(409, "El pedido ya tiene un cobro diferente registrado");
        return prior;
      }
      const [payment] = await tx`insert into order_payments (order_id, amount_cents, method, reference, actor_user_id) values (${order.id},${parsed.data.amountCents},${parsed.data.method},${parsed.data.reference},${actor.userId}) returning amount_cents, method, reference, recorded_at`;
      await tx`insert into staff_audit_events (restaurant_id,actor_user_id,target_user_id,action,metadata) values (${actor.restaurantId},${actor.userId},${actor.userId},'PAYMENT_RECORDED',${tx.json({ order: id, amountCents: parsed.data.amountCents, method: parsed.data.method })})`;
      return payment;
    });
    return NextResponse.json({ data });
  } catch (error) { return apiError(error); }
}
