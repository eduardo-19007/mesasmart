const base = process.env.APP_URL;
if (!base) throw new Error("Configure APP_URL con la URL desplegada");
const target = new URL(base);
if (target.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(target.hostname)) throw new Error("El entorno público debe usar HTTPS");
const timeout = Number(process.env.DEPLOYMENT_TIMEOUT_MS ?? 15000);
if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 90000) throw new Error("DEPLOYMENT_TIMEOUT_MS debe estar entre 1000 y 90000");
let failures = 0;
for (const route of ["/api/health", "/api/menu", "/login"]) {
 const start = performance.now();
 try {
  const response = await fetch(new URL(route, base), { redirect: "manual", signal: AbortSignal.timeout(timeout) });
  const protectedHeaders = response.headers.get("x-content-type-options") === "nosniff" && response.headers.get("x-frame-options") === "DENY";
  const healthy = response.status === 200 && protectedHeaders && (route !== "/api/health" || (await response.json()).status === "ok");
  if (!healthy) failures++;
  console.log(JSON.stringify({ route, status: response.status, protectedHeaders, result: healthy ? "PASS" : "FAIL", responseMs: Math.round(performance.now() - start) }));
 } catch { failures++; console.log(JSON.stringify({ route, result: "FAIL", reason: "Sin respuesta válida" })); }
}
process.exitCode = failures ? 1 : 0;
