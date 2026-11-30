import { spawn } from "node:child_process";
import { lookup } from "node:dns/promises";

export function databaseTarget(value) {
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname || !url.pathname.slice(1)) throw new Error("URL PostgreSQL inválida");
  return { host: url.hostname.replace(/^\[|\]$/g, ""), port: url.port || "5432", database: decodeURIComponent(url.pathname.slice(1)), username: decodeURIComponent(url.username), password: decodeURIComponent(url.password), sslmode: url.searchParams.get("sslmode") };
}
export async function assertSeparateRestore(source, target) {
  const a = databaseTarget(source), b = databaseTarget(target);
  if (a.database !== b.database || a.port !== b.port) return;
  const addresses = async host => new Set((await lookup(host, { all: true })).map(x => x.address.replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1")));
  const left = await addresses(a.host), right = await addresses(b.host);
  if (a.host.toLowerCase() === b.host.toLowerCase() || [...left].some(ip => right.has(ip))) throw new Error("La restauración requiere una base distinta de la base de origen");
}
export function pgEnvironment(value) {
  const t = databaseTarget(value);
  return { ...process.env, PGHOST: t.host, PGPORT: t.port, PGDATABASE: t.database, PGUSER: t.username, PGPASSWORD: t.password, ...(t.sslmode ? { PGSSLMODE: t.sslmode } : {}) };
}
export async function pgTool(name, args, url) {
  const executable = process.env.PG_BIN ? (await import("node:path")).join(process.env.PG_BIN, name + (process.platform === "win32" ? ".exe" : "")) : name;
  await new Promise((resolve, reject) => {
    const child = spawn(executable, args, { env: pgEnvironment(url), stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let failed = false;
    child.stderr.on("data", () => {});
    child.on("error", () => { failed = true; reject(new Error(`No se pudo ejecutar ${name}. Instale PostgreSQL Client Tools o configure PG_BIN`)); });
    child.on("exit", code => { if (!failed) { if (code === 0) resolve(); else reject(new Error(`${name} terminó con código ${code}. Revise permisos, versión y conectividad`)); } });
  });
}
