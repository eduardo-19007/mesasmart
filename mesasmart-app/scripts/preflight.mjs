import { resolve } from "node:path";
import postgres from "postgres";
try { process.loadEnvFile(resolve(import.meta.dirname, "..", ".env.local")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const production = process.argv.includes("--production");
const errors = [];
for (const name of ["DATABASE_URL", "APP_URL", "AUTH_SESSION_SECRET", "QR_SIGNING_SECRET"]) if (!process.env[name]) errors.push(`${name} no configurada`);
for (const name of ["AUTH_SESSION_SECRET", "QR_SIGNING_SECRET"]) if ((process.env[name]?.length ?? 0) < 32) errors.push(`${name} requiere al menos 32 caracteres`);
if (process.env.AUTH_SESSION_SECRET && process.env.AUTH_SESSION_SECRET === process.env.QR_SIGNING_SECRET) errors.push("Los secretos de autenticación y QR deben ser distintos");
try {
 const url = new URL(process.env.APP_URL);
 if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") errors.push("APP_URL debe ser un origen HTTP(S) sin ruta ni credenciales");
 if (production && url.protocol !== "https:") errors.push("Producción requiere APP_URL con HTTPS");
} catch { errors.push("APP_URL inválida"); }
if (!["TEST", "OPERATIONAL"].includes(process.env.ORDER_DATA_SOURCE ?? "TEST")) errors.push("ORDER_DATA_SOURCE debe ser TEST u OPERATIONAL");
if (production && process.env.DEMO_MODE === "true") errors.push("Desactive DEMO_MODE antes del despliegue");
if (errors.length) { for (const error of errors) console.error(error); process.exit(1); }
const sql = postgres(process.env.DATABASE_URL, { max: 1, connect_timeout: 5 });
try {
 const [tenant] = await sql`select id from restaurants where slug=${process.env.RESTAURANT_SLUG ?? "miraflores"}`;
 if (!tenant) throw new Error("Restaurante configurado no encontrado");
 const [migration] = await sql`select name from schema_migrations where name='database/008_operational_completion.sql'`;
 if (!migration) throw new Error("Ejecute las migraciones pendientes");
 const [staff] = await sql`select count(*)::int as count from restaurant_users where restaurant_id=${tenant.id} and role='ADMIN' and active=true`;
 if (production && !staff.count) throw new Error("Cree un administrador activo antes de publicar");
 console.log(JSON.stringify({ status: "PASS", mode: production ? "production" : "local", migrations: "current", activeAdministrators: staff.count, dataSource: process.env.ORDER_DATA_SOURCE ?? "TEST" }));
} catch (error) { console.error(error instanceof Error ? error.message : "Falló la comprobación"); process.exitCode = 1; }
finally { await sql.end(); }
