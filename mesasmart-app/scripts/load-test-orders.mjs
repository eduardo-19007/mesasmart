import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash, createHmac } from "node:crypto";
import postgres from "postgres";
try { process.loadEnvFile(".env.local"); } catch (e) { if (e.code !== "ENOENT") throw e; }
if (process.env.LOAD_TEST_WRITE !== "true") throw new Error("Defina LOAD_TEST_WRITE=true únicamente contra una base de pruebas autorizada");
const base = process.env.LOAD_TEST_URL ?? "http://localhost:3000";
const intents = Number(process.env.LOAD_TEST_REQUESTS ?? 20), concurrency = Number(process.env.LOAD_TEST_CONCURRENCY ?? 5);
const threshold = Number(process.env.LOAD_TEST_MAX_P95_MS ?? 0);
if (!Number.isInteger(intents) || intents < 1 || intents > 50 || !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 20 || !Number.isFinite(threshold) || threshold < 0) throw new Error("Use 1–50 intenciones y concurrencia 1–20");
const sql = postgres(process.env.DATABASE_URL, { max: 3, connect_timeout: 5 });
const slug = "load_" + randomBytes(5).toString("hex"), latencies = [];
let tableId, productId, sessionId, cursor = 0;
const started = performance.now();
try {
 const [tenant] = await sql`select id from restaurants where slug=${process.env.RESTAURANT_SLUG ?? "miraflores"}`;
 assert.ok(tenant, "Restaurante configurado");
 let table;
 for (let n=99; n>=70 && !table; n--) {
  const [row] = await sql`insert into dining_tables(restaurant_id,code,capacity,qr_token_hash) values (${tenant.id},${"M"+n},2,'load-test') on conflict(restaurant_id,code) do nothing returning id,code`;
  if (row) { table=row; tableId=row.id; }
 }
 assert.ok(table, "Se requiere una mesa libre entre M70 y M99");
 const [product] = await sql`insert into products(restaurant_id,slug,name,category,price_cents,base_minutes) values (${tenant.id},${slug},'Carga aislada','Bebidas',100,2) returning id`;
 productId = product.id;
 const secret = process.env.QR_SIGNING_SECRET;
 if (!secret || secret.length < 32) throw new Error("QR_SIGNING_SECRET inválido");
 const expires = Date.now()+600000, payload = table.code+"."+expires+"."+randomBytes(8).toString("hex");
 const token = payload+"."+createHmac("sha256",secret).update(payload).digest("base64url");
 const [session] = await sql`insert into table_sessions(table_id,token_hash,expires_at) values (${tableId},${createHash("sha256").update(token).digest("hex")},${new Date(expires)}) returning id`;
 sessionId=session.id;
 const menu = await (await fetch(new URL("/api/menu",base), { signal:AbortSignal.timeout(10000) })).json();
 assert.ok(menu.data?.some(p=>p.id===slug), "El servidor debe usar la misma base de pruebas");
 const jobs = Array.from({length:intents},()=>({table:table.code,idempotencyKey:randomUUID(),expectedTotalCents:100,items:[{productId:slug,quantity:1,expectedUnitPriceCents:100}]}));
 async function submit(body) {
  const start=performance.now();
  const response=await fetch(new URL("/api/orders",base),{method:"POST",headers:{"Content-Type":"application/json","X-Table-Token":token},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  const result=await response.json();latencies.push(performance.now()-start);
  assert.equal(response.status,201,"Registro bajo carga"); assert.equal(result.data.dataSource,"TEST","La carga debe ejecutarse en modo TEST");
  return result.data.id;
 }
 await Promise.all(Array.from({length:concurrency},async()=>{ while(cursor<jobs.length){const body=jobs[cursor++];const ids=await Promise.all([submit(body),submit(body)]);assert.equal(ids[0],ids[1],"Un pedido por intención pese al reintento concurrente");} }));
 const [count]=await sql`select count(*)::int as count from orders where table_session_id=${sessionId}`;
 assert.equal(count.count,intents,"Conteo persistido sin duplicados");
 latencies.sort((a,b)=>a-b); const percentile=p=>Math.round(latencies[Math.ceil(latencies.length*p)-1]);
 const result={status:"PASS",intents,requests:intents*2,concurrency,orders:count.count,duplicates:0,elapsedMs:Math.round(performance.now()-started),latencyMs:{p50:percentile(.5),p95:percentile(.95),p99:percentile(.99)}};
 console.log(JSON.stringify(result,null,2));
 if(threshold && result.latencyMs.p95>threshold) throw new Error("El p95 excede el umbral configurado");
} finally {
 await sql.begin(async tx=>{
  if(sessionId){await tx`delete from orders where table_session_id=${sessionId}`;await tx`delete from request_limits where bucket=${createHash("sha256").update("orders:"+sessionId).digest("hex")}`;await tx`delete from table_sessions where id=${sessionId}`;}
  if(tableId) await tx`delete from dining_tables where id=${tableId}`;
  if(productId) await tx`delete from products where id=${productId}`;
 });
 await sql.end();
}
