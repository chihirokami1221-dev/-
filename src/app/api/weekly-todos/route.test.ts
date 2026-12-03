import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTestDatabase, type TestDatabase } from "@/lib/testDb";

// このファイルは本番Turso DB・既存のprisma/dev.dbには一切接続・書き込みしない。
// prisma/dev.dbのスキーマだけを読み取り専用で元に、専用の一時SQLiteファイルを作って使う
// (createTestDatabase参照)。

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

const VALID_TODO_BODY = {
  weekStart: "2026-11-30T00:00:00.000Z",
  dayOfWeek: "MON",
  title: "テストタスク",
  priority: "MEDIUM",
};

// --- 未ログイン時のアクセス拒否 ---
test("GET: 未ログインは401", async () => {
  const res = await GET(makeRequest("GET", "/api/weekly-todos"));
  assert.equal(res.status, 401);
  const json = await res.json();
  assert.ok(json.error);
});

test("POST: 未ログインは401(DBに書き込まれない)", async () => {
  const res = await POST(makeRequest("POST", "/api/weekly-todos", { body: VALID_TODO_BODY }));
  assert.equal(res.status, 401);
});

// --- CSRF対策(Origin不一致) ---
test("POST: ログイン済みでもOrigin不一致なら403", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(
    makeRequest("POST", "/api/weekly-todos", {
      cookie,
      origin: "http://evil.example.com",
      body: VALID_TODO_BODY,
    }),
  );
  assert.equal(res.status, 403);
});

test("POST: Originヘッダーが無いと403(安全側に倒して拒否)", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(makeRequest("POST", "/api/weekly-todos", { cookie, origin: null, body: VALID_TODO_BODY }));
  assert.equal(res.status, 403);
});

// --- 不正な入力データの拒否 ---
test("POST: titleが空文字だと400(DB書き込み前に拒否)", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(
    makeRequest("POST", "/api/weekly-todos", { cookie, body: { ...VALID_TODO_BODY, title: "" } }),
  );
  assert.equal(res.status, 400);
  const json = await res.json();
  assert.ok(json.error, "zodのエラー内容が返る");
});

test("POST: dayOfWeekが不正な値だと400", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(
    makeRequest("POST", "/api/weekly-todos", { cookie, body: { ...VALID_TODO_BODY, dayOfWeek: "NOT_A_DAY" } }),
  );
  assert.equal(res.status, 400);
});

// --- 正常系 ---
test("POST→GET: 正常に作成され、同じ週のGETで取得できる(memo列を含む)", async () => {
  const cookie = createSessionCookieValue();
  const createRes = await POST(
    makeRequest("POST", "/api/weekly-todos", { cookie, body: { ...VALID_TODO_BODY, memo: "メモ本文" } }),
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.title, "テストタスク");
  assert.equal(created.memo, "メモ本文");
  assert.ok(created.id);

  const listRes = await GET(makeRequest("GET", `/api/weekly-todos?weekStart=${VALID_TODO_BODY.weekStart}`, { cookie }));
  assert.equal(listRes.status, 200);
  const list = await listRes.json();
  assert.ok(Array.isArray(list));
  assert.ok(list.some((t: { id: string }) => t.id === created.id));
});

// --- エラー時の安全なレスポンス ---
test("POST: 不正な入力エラーのレスポンスにスタックトレース等の内部情報が含まれない", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(makeRequest("POST", "/api/weekly-todos", { cookie, body: { title: "" } }));
  const text = await res.text();
  assert.ok(!text.includes("at "), "スタックトレース行(at ...)を含まない");
  assert.ok(!/[A-Za-z]:\\/.test(text), "ファイルパスを含まない");
});
