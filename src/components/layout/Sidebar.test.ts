import { test } from "node:test";
import assert from "node:assert/strict";
import { NAV_GROUPS } from "./Sidebar";

// AIチャット機能を削除した際、サイドバーからの導線が残っていないことを回帰テストで保証する。
test("サイドバーに/chatへのリンク・「AIチャット」ラベルが存在しない", () => {
  const allItems = NAV_GROUPS.flatMap((g) => g.items);
  assert.ok(!allItems.some((item) => item.href === "/chat"), "/chatへのリンクが残っている");
  assert.ok(!allItems.some((item) => item.label.includes("チャット")), "「チャット」を含むラベルが残っている");
});

test("サイドバーの各リンクは重複しない", () => {
  const hrefs = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
  assert.equal(new Set(hrefs).size, hrefs.length);
});
