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
let POST: typeof import("./route").POST;
let createSessionCookieValue: typeof import("@/lib/auth").createSessionCookieValue;
let SESSION_COOKIE_NAME: typeof import("@/lib/auth").SESSION_COOKIE_NAME;
let prisma: typeof import("@/lib/prisma").prisma;
let roadmapItemId: string;

before(async () => {
  testDb = createTestDatabase();
  process.env.DATABASE_URL = `file:${testDb.path}`;
  process.env.TURSO_DATABASE_URL = "";
  process.env.TURSO_AUTH_TOKEN = "";
  process.env.AUTH_PASSWORD_SALT = FAKE_SALT;
  process.env.AUTH_PASSWORD_HASH = crypto.scryptSync(FAKE_PASSWORD, FAKE_SALT, 64).toString("hex");
  process.env.AUTH_SESSION_SECRET = FAKE_SESSION_SECRET;

  ({ NextRequest } = await import("next/server"));
  ({ POST } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  const category = await prisma.category.create({ data: { key: "work", label: "仕事", color: "#000" } });
  const item = await prisma.roadmapItem.create({ data: { title: "計画", categoryId: category.id, requiredSkills: "" } });
  roadmapItemId = item.id;
});

after(() => {
  testDb.cleanup();
});

function makeRequest(body: unknown, cookie?: string) {
  const headers = new Headers();
  headers.set("host", "localhost:3000");
  headers.set("origin", ORIGIN);
  headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${encodeURIComponent(cookie)}`);
  return new NextRequest(`${ORIGIN}/api/key-actions`, { method: "POST", headers, body: JSON.stringify(body) });
}

// --- 回帰テスト: 存在しないroadmapItemIdは安全な400になる ---
test("POST: 存在しないroadmapItemIdは400(内部情報を含まない)", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(makeRequest({ title: "行動", roadmapItemId: "nonexistent-roadmap-item" }, cookie));
  assert.equal(res.status, 400);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
});

// --- 正常系が維持されていることの確認 ---
test("POST: 有効なroadmapItemIdでは正常に作成できる(201)", async () => {
  const cookie = createSessionCookieValue();
  const res = await POST(makeRequest({ title: "行動", roadmapItemId }, cookie));
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.title, "行動");
});
