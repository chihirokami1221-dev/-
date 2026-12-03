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
let PUT: typeof import("./route").PUT;
let createSessionCookieValue: typeof import("@/lib/auth").createSessionCookieValue;
let SESSION_COOKIE_NAME: typeof import("@/lib/auth").SESSION_COOKIE_NAME;
let prisma: typeof import("@/lib/prisma").prisma;
let categoryId: string;

before(async () => {
  testDb = createTestDatabase();
  process.env.DATABASE_URL = `file:${testDb.path}`;
  process.env.TURSO_DATABASE_URL = "";
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.AUTH_PASSWORD_SALT = FAKE_SALT;
  process.env.AUTH_PASSWORD_HASH = crypto.scryptSync(FAKE_PASSWORD, FAKE_SALT, 64).toString("hex");
  process.env.AUTH_SESSION_SECRET = FAKE_SESSION_SECRET;

  ({ NextRequest } = await import("next/server"));
  ({ PUT } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  const category = await prisma.category.create({ data: { key: "work", label: "仕事", color: "#000" } });
  categoryId = category.id;
});

after(() => {
  testDb.cleanup();
});

function makeRequest(path: string, options: { cookie?: string; origin?: string | null; body?: unknown } = {}) {
  const headers = new Headers();
  headers.set("host", "localhost:3000");
  if (options.origin !== null) headers.set("origin", options.origin ?? ORIGIN);
  if (options.cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${encodeURIComponent(options.cookie)}`);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return new NextRequest(`${ORIGIN}${path}`, {
    method: "PUT",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

const FAKE_ID = "nonexistent-id-0000000000000";

test("PUT: 未ログインは401", async () => {
  const res = await PUT(makeRequest(`/api/categories/${categoryId}`, { body: { longTermPlan: "計画" } }), {
    params: Promise.resolve({ id: categoryId }),
  });
  assert.equal(res.status, 401);
});

test("PUT: Origin不一致は403", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest(`/api/categories/${categoryId}`, { cookie, origin: "http://evil.example.com", body: { longTermPlan: "計画" } }),
    { params: Promise.resolve({ id: categoryId }) },
  );
  assert.equal(res.status, 403);
});

test("PUT: longTermPlanが10000文字を超えると400", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest(`/api/categories/${categoryId}`, { cookie, body: { longTermPlan: "a".repeat(10001) } }),
    { params: Promise.resolve({ id: categoryId }) },
  );
  assert.equal(res.status, 400);
});

test("PUT: 正常に長期指針を更新できる", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest(`/api/categories/${categoryId}`, { cookie, body: { longTermPlan: "新しい長期指針" } }),
    { params: Promise.resolve({ id: categoryId }) },
  );
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.longTermPlan, "新しい長期指針");
});

test("PUT: 存在しないIDの更新は、内部エラーを漏らさず404になる", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(makeRequest(`/api/categories/${FAKE_ID}`, { cookie, body: { longTermPlan: "x" } }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
  assert.ok(!text.includes("at "));
});
