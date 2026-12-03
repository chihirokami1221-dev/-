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
let DELETE: typeof import("./route").DELETE;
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
  ({ PUT, DELETE } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));
});

after(async () => {
  testDb.cleanup();
});

function makeRequest(
  method: string,
  path: string,
  options: { cookie?: string; origin?: string | null; body?: unknown } = {},
) {
  const headers = new Headers();
  headers.set("host", "localhost:3000");
  if (options.origin !== null) headers.set("origin", options.origin ?? ORIGIN);
  if (options.cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${encodeURIComponent(options.cookie)}`);
  if (options.body !== undefined) headers.set("content-type", "application/json");

  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

async function createTodo() {
  return prisma.weeklyTodoItem.create({
    data: { weekStart: new Date("2026-11-30T00:00:00.000Z"), dayOfWeek: "MON", title: "既存タスク" },
  });
}

const FAKE_ID = "nonexistent-id-0000000000000";

// --- 未ログイン時のアクセス拒否 ---
test("PUT: 未ログインは401", async () => {
  const todo = await createTodo();
  const res = await PUT(makeRequest("PUT", `/api/weekly-todos/${todo.id}`, { body: { isDone: true } }), {
    params: Promise.resolve({ id: todo.id }),
  });
  assert.equal(res.status, 401);
});

test("DELETE: 未ログインは401", async () => {
  const todo = await createTodo();
  const res = await DELETE(makeRequest("DELETE", `/api/weekly-todos/${todo.id}`), {
    params: Promise.resolve({ id: todo.id }),
  });
  assert.equal(res.status, 401);
});

// --- CSRF対策 ---
test("PUT: Origin不一致は403", async () => {
  const todo = await createTodo();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/weekly-todos/${todo.id}`, {
      cookie,
      origin: "http://evil.example.com",
      body: { isDone: true },
    }),
    { params: Promise.resolve({ id: todo.id }) },
  );
  assert.equal(res.status, 403);
});

// --- 不正な入力データの拒否 ---
test("PUT: priorityが不正な値だと400", async () => {
  const todo = await createTodo();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/weekly-todos/${todo.id}`, { cookie, body: { priority: "INVALID" } }),
    { params: Promise.resolve({ id: todo.id }) },
  );
  assert.equal(res.status, 400);
});

test("PUT: memoが2000文字を超えると400", async () => {
  const todo = await createTodo();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/weekly-todos/${todo.id}`, { cookie, body: { memo: "a".repeat(2001) } }),
    { params: Promise.resolve({ id: todo.id }) },
  );
  assert.equal(res.status, 400);
});

// --- 正常系 ---
test("PUT: isDone/memoを正常に更新できる", async () => {
  const todo = await createTodo();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/weekly-todos/${todo.id}`, { cookie, body: { isDone: true, memo: "完了メモ" } }),
    { params: Promise.resolve({ id: todo.id }) },
  );
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.isDone, true);
  assert.equal(updated.memo, "完了メモ");
});

test("DELETE: 正常に削除でき、以後の取得で存在しない", async () => {
  const todo = await createTodo();
  const cookie = createSessionCookieValue();
  const res = await DELETE(makeRequest("DELETE", `/api/weekly-todos/${todo.id}`, { cookie }), {
    params: Promise.resolve({ id: todo.id }),
  });
  assert.equal(res.status, 200);

  const stillThere = await prisma.weeklyTodoItem.findUnique({ where: { id: todo.id } });
  assert.equal(stillThere, null);
});

// --- 異常系: 存在しないIDへの操作が安全なレスポンスになる ---
test("PUT: 存在しないIDの更新は、内部エラーを漏らさず404になる", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(makeRequest("PUT", `/api/weekly-todos/${FAKE_ID}`, { cookie, body: { isDone: true } }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"), "Prismaの内部エラー文字列を含まない");
  assert.ok(!text.includes("at "), "スタックトレースを含まない");
});

test("DELETE: 存在しないIDの削除は、内部エラーを漏らさず404になる", async () => {
  const cookie = createSessionCookieValue();
  const res = await DELETE(makeRequest("DELETE", `/api/weekly-todos/${FAKE_ID}`, { cookie }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"), "Prismaの内部エラー文字列を含まない");
});
