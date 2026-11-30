import "server-only";
import { createHash } from "node:crypto";
import { getDatabase } from "./server-db";
import { ApiError } from "./api";

export async function enforceRateLimit(key: string, limit: number, windowSeconds: number) {
  const bucket = createHash("sha256").update(key).digest("hex");
  const [row] = await getDatabase()`insert into request_limits (bucket) values (${bucket}) on conflict (bucket) do update set
    attempts=case when request_limits.window_started < now()-make_interval(secs => ${windowSeconds}) then 1 else request_limits.attempts+1 end,
    window_started=case when request_limits.window_started < now()-make_interval(secs => ${windowSeconds}) then now() else request_limits.window_started end returning attempts`;
  if (row.attempts > limit) throw new ApiError(429, "Demasiadas solicitudes. Espere antes de reintentar.", "RATE_LIMITED");
}
