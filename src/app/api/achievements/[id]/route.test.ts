import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createTestDatabase, type TestDatabase } from "@/lib/testDb";

// このファイルは本番Turso DB・既存のprisma/dev.dbには一切接続・書き込みしない(weekly-todos/route.test.ts参照)。

const FAKE_SALT = "test-salt-not-real";
const FAKE_PASSWORD = "test-password-123";
const FAKE_SESSION_SECRET = "test-session-secret-not-real";
const ORIGIN = "http://localhost:3000";
const FAKE_ID = "nonexistent-id-0000000000000";

let testDb: TestDatabase;
let NextRequest: typeof import("next/server").NextRequest;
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
  ({ PUT, DELETE } = await import("./route"));
  ({ createSessionCookieValue, SESSION_COOKIE_NAME } = await import("@/lib/auth"));
  ({ prisma } = await import("@/lib/prisma"));

  const category = await prisma.category.create({ data: { key: "work", label: "仕事", color: "#000" } });
  categoryId = category.id;
});

after(() => {
  testDb.cleanup();
});

function makeRequest(method: string, path: string, body: unknown, cookie?: string) {
  const headers = new Headers();
  headers.set("host", "localhost:3000");
  headers.set("origin", ORIGIN);
  if (body !== undefined) headers.set("content-type", "application/json");
  if (cookie) headers.set("cookie", `${SESSION_COOKIE_NAME}=${encodeURIComponent(cookie)}`);
  return new NextRequest(`${ORIGIN}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
}

async function createAchievement() {
  return prisma.achievement.create({
    data: {
      title: "既存実績",
      challenge: "",
      action: "",
      result: "",
      skillsUsed: "",
      date: new Date("2026-11-30T00:00:00.000Z"),
      categoryId,
    },
  });
}

// --- 回帰テスト: 存在しないIDの更新・削除が、未処理例外(500)にならず安全な404になる ---
test("PUT: 存在しないIDの更新は404(内部情報を含まない、$transaction経由でも安全)", async () => {
  const cookie = createSessionCookieValue();
  const res = await PUT(makeRequest("PUT", `/api/achievements/${FAKE_ID}`, { title: "x" }, cookie), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
  const text = await res.text();
  assert.ok(!text.includes("PrismaClient"));
  assert.ok(!text.includes("at "));
});

test("DELETE: 存在しないIDの削除は404(内部情報を含まない)", async () => {
  const cookie = createSessionCookieValue();
  const res = await DELETE(makeRequest("DELETE", `/api/achievements/${FAKE_ID}`, undefined, cookie), {
    params: Promise.resolve({ id: FAKE_ID }),
  });
  assert.equal(res.status, 404);
});

// --- 正常系が維持されていることの確認 ---
test("PUT: 既存実績のtitleとaxisKeysを正常に更新できる", async () => {
  const achievement = await createAchievement();
  const cookie = createSessionCookieValue();
  const res = await PUT(
    makeRequest("PUT", `/api/achievements/${achievement.id}`, { title: "更新後タイトル", axisKeys: ["specialist_skill"] }, cookie),
    { params: Promise.resolve({ id: achievement.id }) },
  );
  assert.equal(res.status, 200);
  const updated = await res.json();
  assert.equal(updated.title, "更新後タイトル");
  assert.equal(updated.axisLinks.length, 1);
});
