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
let POST: typeof import("./route").POST;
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
  ({ GET, POST } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  const category = await prisma.category.create({
    data: { key: "work", label: "仕事", color: "#000000" },
  });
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

function validBody() {
  return { date: "2026-11-30T00:00:00.000Z", categoryId, content: "今日の日記本文" };
}

// --- 未ログイン時のアクセス拒否 ---
test("GET: 未ログインは401", async () => {
  const res = await GET(makeRequest("GET", "/api/diary"));
  assert.equal(res.status, 401);
});

test("POST: 未ログインは401", async () => {
  const res = await POST(makeRequest("POST", "/api/diary", { body: validBody() }));
  assert.equal(res.status, 401);
});

// --- CSRF対策 ---
test("POST: Origin不一致は403", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(
    makeRequest("POST", "/api/diary", { cookie, origin: "http://evil.example.com", body: validBody() }),
  );
  assert.equal(res.status, 403);
});

// --- 不正な入力データの拒否 ---
test("POST: contentが空文字だと400", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(makeRequest("POST", "/api/diary", { cookie, body: { ...validBody(), content: "" } }));
  assert.equal(res.status, 400);
});

// --- 回帰テスト: 存在しないcategoryIdは安全な400になる ---
test("POST: 存在しないcategoryIdは400(内部情報を含まない)", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(
    makeRequest("POST", "/api/diary", { cookie, body: { ...validBody(), categoryId: "nonexistent-category" } }),
  );
  assert.equal(res.status, 400);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
  assert.ok(!/[A-Za-z]:\\/.test(text));
});

// --- 正常系 ---
test("POST→GET: 正常に作成され、categoryId絞り込み・keyword検索で取得できる", async () => {
  const cookie = createSessionCookieValue();
  const createRes = await POST(makeRequest("POST", "/api/diary", { cookie, body: validBody() }));
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.content, "今日の日記本文");

  const byCategory = await GET(makeRequest("GET", `/api/diary?categoryId=${categoryId}`, { cookie }));
  const byCategoryList = await byCategory.json();
  assert.ok(byCategoryList.some((e: { id: string }) => e.id === created.id));

  const byKeyword = await GET(makeRequest("GET", "/api/diary?keyword=日記本文", { cookie }));
  const byKeywordList = await byKeyword.json();
  assert.ok(byKeywordList.some((e: { id: string }) => e.id === created.id));
});
