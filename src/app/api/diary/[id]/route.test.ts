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
let PUT: typeof import("./route").PUT;
let DELETE: typeof import("./route").DELETE;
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
  ({ GET, PUT, DELETE } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  const category = await prisma.category.create({ data: { key: "work", label: "仕事", color: "#000000" } });
  categoryId = category.id;
});

after(() => {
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

async function createEntry() {
  return prisma.diaryEntry.create({
    data: { date: new Date("2026-11-30T00:00:00.000Z"), categoryId, content: "既存の日記" },
  });
}

const FAKE_ID = "nonexistent-id-0000000000000";

// --- 未ログイン時のアクセス拒否 ---
test("GET: 未ログインは401", async () => {
  const entry = await createEntry();
  const res = await GET(makeRequest("GET", `/api/diary/${entry.id}`), { params: Promise.resolve({ id: entry.id }) });
  assert.equal(res.status, 401);
});

test("PUT: 未ログインは401", async () => {
  const entry = await createEntry();
  const res = await PUT(makeRequest("PUT", `/api/diary/${entry.id}`, { body: { content: "書き換え" } }), {
    params: Promise.resolve({ id: entry.id }),
  });
  assert.equal(res.status, 401);
});

test("DELETE: 未ログインは401", async () => {
  const entry = await createEntry();
  const res = await DELETE(makeRequest("DELETE", `/api/diary/${entry.id}`), {
    params: Promise.resolve({ id: entry.id }),
  });
  assert.equal(res.status, 401);
});

// --- CSRF対策 ---
test("PUT: Origin不一致は403", async () => {
  const entry = await createEntry();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/diary/${entry.id}`, { cookie, origin: "http://evil.example.com", body: { content: "x" } }),
    { params: Promise.resolve({ id: entry.id }) },
  );
  assert.equal(res.status, 403);
});

// --- 存在しないID(GET) ---
test("GET: 存在しないIDは404(安全なエラーメッセージのみ)", async () => {
  const cookie = createSessionCookieValue();
  const res = await GET(makeRequest("GET", `/api/diary/${FAKE_ID}`, { cookie }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const json = await res.json();
  assert.ok(!JSON.stringify(json).includes("Prisma"));
});

// --- 回帰テスト: 存在しないcategoryIdへの更新は安全な400になる ---
test("PUT: 存在しないcategoryIdへの更新は400(内部情報を含まない)", async () => {
  const entry = await createEntry();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/diary/${entry.id}`, { cookie, body: { categoryId: "nonexistent-category" } }),
    { params: Promise.resolve({ id: entry.id }) },
  );
  assert.equal(res.status, 400);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
});

// --- 正常系 ---
test("PUT: contentを正常に更新できる", async () => {
  const entry = await createEntry();
  const cookie = createSessionCookieValue();
  const res = await PUT(makeRequest("PUT", `/api/diary/${entry.id}`, { cookie, body: { content: "更新後の内容" } }), {
    params: Promise.resolve({ id: entry.id }),
  });
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.content, "更新後の内容");
});

test("DELETE: 正常に削除できる", async () => {
  const entry = await createEntry();
  const cookie = createSessionCookieValue();
  const res = await DELETE(makeRequest("DELETE", `/api/diary/${entry.id}`, { cookie }), {
    params: Promise.resolve({ id: entry.id }),
  });
  assert.equal(res.status, 200);
  const stillThere = await prisma.diaryEntry.findUnique({ where: { id: entry.id } });
  assert.equal(stillThere, null);
});

// --- 異常系: 存在しないIDへの更新・削除が安全なレスポンスになる ---
test("PUT: 存在しないIDの更新は、内部エラーを漏らさず404になる", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(makeRequest("PUT", `/api/diary/${FAKE_ID}`, { cookie, body: { content: "x" } }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
  assert.ok(!text.includes("at "));
});

test("DELETE: 存在しないIDの削除は、内部エラーを漏らさず404になる", async () => {
  const cookie = createSessionCookieValue();
  const res = await DELETE(makeRequest("DELETE", `/api/diary/${FAKE_ID}`, { cookie }), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
});
