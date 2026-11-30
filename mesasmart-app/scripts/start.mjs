import { cp, access } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
const root = resolve(import.meta.dirname, "..");
try { process.loadEnvFile(resolve(root, ".env.local")); } catch (e) { if (e.code !== "ENOENT") throw e; }
const standalone = resolve(root, ".next/standalone");
try { await access(resolve(standalone, "server.js")); } catch { throw new Error("Ejecute npm run build antes de iniciar producción"); }
await cp(resolve(root, ".next/static"), resolve(standalone, ".next/static"), { recursive: true });
try { await access(resolve(root,"public")); await cp(resolve(root,"public"),resolve(standalone,"public"),{recursive:true}); } catch (e) { if(e.code!=="ENOENT") throw e; }
const child = spawn(process.execPath, [resolve(standalone, "server.js")], { stdio: "inherit", windowsHide: true, env: { ...process.env, NODE_ENV: "production", HOSTNAME: process.env.HOSTNAME || "0.0.0.0", PORT: process.env.PORT || "3000" } });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", () => { console.error("No se pudo iniciar el servidor"); process.exitCode = 1; });
child.on("exit", code => { process.exitCode = code ?? 1; });
