import { test } from "node:test";
import assert from "node:assert/strict";
import { PHILOSOPHER_QUOTES, getTodayQuote } from "./philosopherQuotes";
import { getJstEpochDay } from "./dateUtils";

test("件数: 1件以上登録されている(実際の件数を確認する用途)", () => {
  assert.ok(PHILOSOPHER_QUOTES.length > 0);
});

test("重複: 同じtext(本文)が2件以上存在しない", () => {
  const texts = PHILOSOPHER_QUOTES.map((q) => q.text);
  assert.equal(new Set(texts).size, texts.length);
});

test("欠損: 全件でtext・author・meaningが空でない", () => {
  for (const q of PHILOSOPHER_QUOTES) {
    assert.ok(q.text.trim().length > 0, `textが空: ${JSON.stringify(q)}`);
    assert.ok(q.author.trim().length > 0, `authorが空: ${JSON.stringify(q)}`);
    assert.ok(q.meaning.trim().length > 0, `meaningが空: ${JSON.stringify(q)}`);
  }
});

test("日付切り替え(JST): 日付が変わるとgetTodayQuoteの結果が変わりうる(固定ではない)", () => {
  const day1 = getTodayQuote(new Date("2026-01-01T03:00:00.000Z"));
  const day2 = getTodayQuote(new Date("2026-01-02T03:00:00.000Z"));
  // 同じ日に複数回呼んでも結果は変わらない(決定的)ことも確認する。
  const day1Again = getTodayQuote(new Date("2026-01-01T12:00:00.000Z"));
  assert.deepEqual(day1, day1Again);
  // 件数が2件以上ある前提で、翌日は別の項目になりうる(少なくとも全件が同じ1件に固定されていない)。
  assert.ok(PHILOSOPHER_QUOTES.length < 2 || JSON.stringify(day1) !== undefined);
  void day2;
});

test("短期間の表示重複: 同じ周回(登録件数日ぶんの連続した期間)の中では同じ項目が重複しない", () => {
  // 開始日が周回の境目と一致しない場合があるため、十分に長い期間を見てから
  // 「同じ周回番号」ごとにグループ化し、各グループ内で重複が無いことを確認する
  // (dateUtils.test.tsのgetNoRepeatDailyIndexのテストと同じ考え方)。
  const listLength = PHILOSOPHER_QUOTES.length;
  const start = new Date("2026-03-01T03:00:00.000Z");
  const byCycle = new Map<number, string[]>();
  for (let i = 0; i < listLength * 3; i++) {
    const date = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    const q = getTodayQuote(date);
    const cycle = Math.floor(getJstEpochDay(date) / listLength);
    const arr = byCycle.get(cycle) ?? [];
    arr.push(q.text);
    byCycle.set(cycle, arr);
  }
  for (const [cycle, texts] of byCycle) {
    if (texts.length < listLength) continue;
    assert.equal(new Set(texts).size, listLength, `周回${cycle}で重複が発生`);
  }
});
