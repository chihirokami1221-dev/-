import { test } from "node:test";
import assert from "node:assert/strict";
import { BOOK_RECOMMENDATIONS, getTodayBook } from "./bookRecommendations";
import { getJstEpochDay } from "./dateUtils";

const CATEGORY_KEYS = Object.keys(BOOK_RECOMMENDATIONS);

test("件数: 各カテゴリーに1件以上登録されている(実際の件数を確認する用途)", () => {
  for (const key of CATEGORY_KEYS) {
    assert.ok(BOOK_RECOMMENDATIONS[key].length > 0, `${key}が0件`);
  }
});

test("重複: 各カテゴリー内で同じtitleが2件以上存在しない", () => {
  for (const key of CATEGORY_KEYS) {
    const titles = BOOK_RECOMMENDATIONS[key].map((b) => b.title);
    assert.equal(new Set(titles).size, titles.length, `${key}内にtitleの重複がある`);
  }
});

test("欠損: 全件でtitle・author・reasonが空でない", () => {
  for (const key of CATEGORY_KEYS) {
    for (const b of BOOK_RECOMMENDATIONS[key]) {
      assert.ok(b.title.trim().length > 0, `titleが空: ${JSON.stringify(b)}`);
      assert.ok(b.author.trim().length > 0, `authorが空: ${JSON.stringify(b)}`);
      assert.ok(b.reason.trim().length > 0, `reasonが空: ${JSON.stringify(b)}`);
    }
  }
});

test("日付切り替え(JST): 同じ日に複数回呼んでも結果は変わらない", () => {
  for (const key of CATEGORY_KEYS) {
    const a = getTodayBook(key, new Date("2026-01-01T03:00:00.000Z"));
    const b = getTodayBook(key, new Date("2026-01-01T12:00:00.000Z"));
    assert.deepEqual(a, b);
  }
});

test("短期間の表示重複: 同じ周回(登録件数日ぶんの連続した期間)の中では同じ書籍が重複しない(カテゴリーごと)", () => {
  const start = new Date("2026-03-01T03:00:00.000Z");
  for (const key of CATEGORY_KEYS) {
    const listLength = BOOK_RECOMMENDATIONS[key].length;
    const byCycle = new Map<number, string[]>();
    for (let i = 0; i < listLength * 3; i++) {
      const date = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
      const b = getTodayBook(key, date);
      assert.ok(b);
      const cycle = Math.floor(getJstEpochDay(date) / listLength);
      const arr = byCycle.get(cycle) ?? [];
      arr.push(b!.title);
      byCycle.set(cycle, arr);
    }
    for (const [cycle, titles] of byCycle) {
      if (titles.length < listLength) continue;
      assert.equal(new Set(titles).size, listLength, `${key}の周回${cycle}で重複が発生`);
    }
  }
});

test("未登録のカテゴリーキーはnullを返す(存在しないカテゴリーで例外を投げない)", () => {
  assert.equal(getTodayBook("nonexistent-category"), null);
});
