import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { assertSeparateRestore, pgTool } from "./database-tools.mjs";
try { process.loadEnvFile(resolve(import.meta.dirname, "..", ".env.local")); } catch (e) { if (e.code !== "ENOENT") throw e; }
if (!process.env.DATABASE_URL || !process.env.RESTORE_DATABASE_URL || !process.argv[2]) throw new Error("Uso: npm run db:restore -- ruta.backup. Configure DATABASE_URL y RESTORE_DATABASE_URL (base vacía separada)");
await assertSeparateRestore(process.env.DATABASE_URL, process.env.RESTORE_DATABASE_URL);
const file = resolve(process.argv[2]), expected = (await readFile(file + ".sha256", "utf8")).trim();
const actual = createHash("sha256").update(await readFile(file)).digest("hex");
if (!/^[a-f0-9]{64}$/.test(expected) || actual !== expected) throw new Error("La huella del respaldo no coincide");
const sql = postgres(process.env.RESTORE_DATABASE_URL, { max: 1, connect_timeout: 5 });
const start = Date.now();
try {
 const [empty] = await sql`select count(*)::int as count from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p','v','m','S') and n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%'`;
 if (empty.count) throw new Error("La base destino debe estar vacía. No se borrará ningún objeto existente");
 await pgTool("pg_restore", ["--no-owner", "--no-privileges", "--exit-on-error", "--single-transaction", "--dbname", process.env.RESTORE_DATABASE_URL ? (await import("./database-tools.mjs")).databaseTarget(process.env.RESTORE_DATABASE_URL).database : "", file], process.env.RESTORE_DATABASE_URL);
 const [counts] = await sql`select (select count(*)::int from schema_migrations) as migrations,(select count(*)::int from orders) as orders,(select count(*)::int from order_events) as events,(select count(*)::int from order_payments) as payments`;
 if (counts.migrations !== 8) throw new Error("La copia restaurada no tiene las ocho migraciones esperadas");
 console.log(JSON.stringify({ status: "PASS", restoredToSeparateDatabase: true, durationMs: Date.now() - start, backupSha256: actual, counts }));
} finally { await sql.end(); }
