import { test } from "node:test";
import assert from "node:assert/strict";
import { assertSeparateRestore, databaseTarget, pgEnvironment } from "./database-tools.mjs";

test("Restauración rechaza la base de origen y alias loopback", async () => {
 await assert.rejects(assertSeparateRestore("postgres://a:b@localhost:5432/mesa", "postgres://other:pass@127.0.0.1:5432/mesa"));
 await assertSeparateRestore("postgres://a:b@localhost:5432/mesa", "postgres://a:b@localhost:5432/mesa_restore");
});
test("Herramientas PostgreSQL conservan credenciales codificadas y TLS sin argumentos secretos", () => {
 const url = "postgresql://app:p%40ss%3Aword@localhost/db%20test?sslmode=require";
 const t = databaseTarget(url), env = pgEnvironment(url);
 assert.equal(t.password, "p@ss:word"); assert.equal(t.database, "db test"); assert.equal(env.PGSSLMODE, "require"); assert.equal(env.PGPORT, "5432");
 assert.throws(() => databaseTarget("https://localhost/db"));
});
