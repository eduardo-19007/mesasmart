import { randomBytes, randomUUID, scryptSync, createHash } from "node:crypto";
import { writeFile, readFile, mkdir, unlink } from "node:fs/promises";
import postgres from "postgres";
try { process.loadEnvFile(".env.local"); } catch (e) { if (e.code !== "ENOENT") throw e; }
const base = process.env.TEST_BASE_URL ?? process.env.APP_URL ?? "http://localhost:3000";
const sql = postgres(process.env.DATABASE_URL, { max: 1 });
const file = ".qa-browser-fixture.json";
try {
  if (process.argv[2] === "cleanup") {
    const fixture = JSON.parse(await readFile(file, "utf8"));
    await sql.begin(async tx => {
      await tx`delete from order_events where order_id in (select o.id from orders o join table_sessions s on s.id=o.table_session_id where s.table_id=${fixture.tableId})`;
      await tx`delete from order_items where order_id in (select o.id from orders o join table_sessions s on s.id=o.table_session_id where s.table_id=${fixture.tableId})`;
      await tx`delete from orders where table_session_id in (select id from table_sessions where table_id=${fixture.tableId})`;
      const sessions = await tx`select id from table_sessions where table_id=${fixture.tableId}`;
      const buckets = sessions.map(s => createHash("sha256").update("orders:" + s.id).digest("hex"));
      if (buckets.length) await tx`delete from request_limits where bucket in ${tx(buckets)}`;
      await tx`delete from table_audit_events where table_id=${fixture.tableId} or actor_user_id=${fixture.id}`;
      await tx`delete from staff_audit_events where actor_user_id=${fixture.id} or target_user_id=${fixture.id}`;
      await tx`delete from table_sessions where table_id=${fixture.tableId}`;
      await tx`delete from dining_tables where id=${fixture.tableId}`;
      await tx`delete from restaurant_users where id=${fixture.id}`;
    });
    await unlink(file); console.log("Fixture visual eliminado.");
  } else {
    try { await readFile(file); throw new Error("Ya existe un fixture, use cleanup antes de recrearlo"); }
    catch(e) { if(e.code !== "ENOENT") throw e; }
    const username = "qa_ui_" + randomBytes(5).toString("hex");
    const password = randomBytes(18).toString("base64url");
    const salt = randomBytes(16).toString("hex");
    const hash = "scrypt$" + salt + "$" + scryptSync(password,salt,64).toString("base64url");
    const [r] = await sql`select id from restaurants where slug=${process.env.RESTAURANT_SLUG ?? "miraflores"}`;
    const fixture = await sql.begin(async tx => {
      const [user] = await tx`insert into restaurant_users (restaurant_id,auth_user_id,username,password_hash,role) values (${r.id},${randomUUID()},${username},${hash},'ADMIN') returning id`;
      let table;
      for (let n=99; n>=70 && !table; n--) { [table] = await tx`insert into dining_tables (restaurant_id,code,capacity,qr_token_hash) values (${r.id},${"M"+n},4,'qa') on conflict(restaurant_id,code) do nothing returning id,code`; }
      if (!table) throw new Error("No hay mesa libre para la prueba visual");
      return { id:user.id, tableId:table.id, tableCode:table.code };
    });
    await mkdir("qa",{recursive:true});
    await writeFile(file,JSON.stringify(fixture));
    const login = await fetch(base+"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username,password})});
    if (!login.ok) throw new Error("No se pudo iniciar el usuario temporal");
    const cookie = login.headers.get("set-cookie").split(";")[0];
    const access = await fetch(base+"/api/table-sessions",{method:"POST",headers:{"Content-Type":"application/json",Cookie:cookie},body:JSON.stringify({table:fixture.tableCode})});
    const result = await access.json();
    if (!access.ok) throw new Error("No se pudo abrir la sesión de prueba");
    console.log(JSON.stringify({username,password,accessUrl:result.data.accessUrl}));
  }
} finally { await sql.end(); }
