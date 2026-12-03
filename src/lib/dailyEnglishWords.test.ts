import { test } from "node:test";
import assert from "node:assert/strict";
import { ENGLISH_WORDS, getTodayWord } from "./dailyEnglishWords";
import { getJstEpochDay } from "./dateUtils";

test("件数: 1件以上登録されている(実際の件数を確認する用途)", () => {
  assert.ok(ENGLISH_WORDS.length > 0);
});

test("重複: 同じwordが2件以上存在しない", () => {
  const words = ENGLISH_WORDS.map((w) => w.word);
  assert.equal(new Set(words).size, words.length, "重複したwordがある");
});

test("欠損: 全件でword・meaning・example・exampleJaが空でない", () => {
  for (const w of ENGLISH_WORDS) {
    assert.ok(w.word.trim().length > 0, `wordが空: ${JSON.stringify(w)}`);
    assert.ok(w.meaning.trim().length > 0, `meaningが空: ${JSON.stringify(w)}`);
    assert.ok(w.example.trim().length > 0, `exampleが空: ${JSON.stringify(w)}`);
    assert.ok(w.exampleJa.trim().length > 0, `exampleJaが空: ${JSON.stringify(w)}`);
  }
});

test("整合性: meaningに日本語(ひらがな・カタカナ・漢字)が含まれる", () => {
  const jpPattern = /[぀-ヿ一-鿿]/;
  for (const w of ENGLISH_WORDS) {
    assert.ok(jpPattern.test(w.meaning), `meaningに日本語が含まれない: ${w.word}`);
  }
});

test("日付切り替え(JST): 同じ日に複数回呼んでも結果は変わらない", () => {
  const a = getTodayWord(new Date("2026-01-01T03:00:00.000Z"));
  const b = getTodayWord(new Date("2026-01-01T12:00:00.000Z"));
  assert.deepEqual(a, b);
});

test("短期間の表示重複: 同じ周回(登録件数日ぶんの連続した期間)の中では同じ単語が重複しない", () => {
  const listLength = ENGLISH_WORDS.length;
  const start = new Date("2026-03-01T03:00:00.000Z");
  const byCycle = new Map<number, string[]>();
  for (let i = 0; i < listLength * 3; i++) {
    const date = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    const w = getTodayWord(date);
    const cycle = Math.floor(getJstEpochDay(date) / listLength);
    const arr = byCycle.get(cycle) ?? [];
    arr.push(w.word);
    byCycle.set(cycle, arr);
  }
  for (const [cycle, words] of byCycle) {
    if (words.length < listLength) continue;
    assert.equal(new Set(words).size, listLength, `周回${cycle}で重複が発生`);
  }
});
