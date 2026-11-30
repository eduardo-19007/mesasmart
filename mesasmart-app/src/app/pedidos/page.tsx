import { requireStaff } from "@/lib/staff-auth";
import { OrderHistory } from "@/components/order-history";
export default async function HistoryPage() {
  const actor = await requireStaff(["ADMIN", "WAITER"]);
  return <OrderHistory role={actor.role as "ADMIN" | "WAITER"}/>;
}
