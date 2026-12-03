import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTestDatabase, type TestDatabase } from "@/lib/testDb";

// このファイルは本番Turso DB・既存のprisma/dev.dbには一切接続・書き込みしない(weekly-todos/route.test.ts参照)。

const FAKE_SALT = "test-salt-not-real";
const FAKE_PASSWORD = "test-password-123";
const FAKE_SESSION_SECRET = "test-session-secret-not-real";
const ORIGIN = "http://localhost:3000";

let testDb: TestDatabase;
let NextRequest: typeof import("next/server").NextRequest;
let GET: typeof import("./route").GET;
let createSessionCookieValue: typeof import("@/lib/auth").createSessionCookieValue;
let SESSION_COOKIE_NAME: typeof import("@/lib/auth").SESSION_COOKIE_NAME;
let prisma: typeof import("@/lib/prisma").prisma;

before(async () => {
  testDb = createTestDatabase();
  process.env.DATABASE_URL = `file:${testDb.path}`;
  process.env.TURSO_DATABASE_URL = "";
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.AUTH_PASSWORD_SALT = FAKE_SALT;
  process.env.AUTH_PASSWORD_HASH = crypto.scryptSync(FAKE_PASSWORD, FAKE_SALT, 64).toString("hex");
  process.env.AUTH_SESSION_SECRET = FAKE_SESSION_SECRET;

  ({ NextRequest } = await import("next/server"));
  ({ GET } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  await prisma.category.createMany({
    data: [
      { key: "work", label: "仕事", color: "#000", sortOrder: 1 },
      { key: "music", label: "音楽", color: "#111", sortOrder: 0 },
    ],
  });
});

after(() => {
  testDb.cleanup();
});

function makeRequest(path: string, cookie?: string) {
  const headers = new Headers();
  headers.set("host", "localhost:3000");
  if (cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${encodeURIComponent(cookie)}`);
  return new NextRequest(`${ORIGIN}${path}`, { headers });
}

test("GET: 未ログインは401", async () => {
  const res = await GET(makeRequest("/api/categories"));
  assert.equal(res.status, 401);
});

test("GET: ログイン済みはsortOrder昇順で一覧取得できる", async () => {
  const cookie = createSessionCookieValue();
  const res = await GET(makeRequest("/api/categories", cookie));
  assert.equal(res.status, 200);
  const list = await res.json();
  assert.equal(list.length, 2);
  assert.equal(list[0].key, "music");
  assert.equal(list[1].key, "work");
});
