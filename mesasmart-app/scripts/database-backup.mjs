import { open, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { createHash } from "node:crypto";
import { pgTool } from "./database-tools.mjs";
try { process.loadEnvFile(resolve(import.meta.dirname, "..", ".env.local")); } catch (e) { if (e.code !== "ENOENT") throw e; }
if (!process.env.DATABASE_URL || !process.argv[2]) throw new Error("Uso: npm run db:backup -- ruta.backup (DATABASE_URL configurada)");
const target = resolve(process.argv[2]);
await mkdir(dirname(target), { recursive: true });
const reserved = await open(target, "wx"); await reserved.close();
try {
 await pgTool("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", "--file", target], process.env.DATABASE_URL);
 const bytes = await readFile(target), hash = createHash("sha256").update(bytes).digest("hex");
 await writeFile(target + ".sha256", hash + "\n", { flag: "wx" });
 console.log(JSON.stringify({ status: "PASS", path: target, bytes: bytes.length, sha256: hash }));
} catch (e) { await rm(target, { force: true }); throw e; }
