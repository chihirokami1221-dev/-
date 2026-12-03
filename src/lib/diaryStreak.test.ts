import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDiaryStreak } from "./diaryStreak";

// 基準日: JST 2026-12-03 12:00(UTC 2026-12-03T03:00:00.000Z)
const TODAY = new Date("2026-12-03T03:00:00.000Z");
function jst(dateStr: string): Date {
  // "YYYY-MM-DD"をJSTの正午としてDate化する(日付境界の前後に寄らない安全な時刻)。
  return new Date(`${dateStr}T03:00:00.000Z`);
}

test("今日・昨日・一昨日と連続していれば3", () => {
  const dates = [jst("2026-12-03"), jst("2026-12-02"), jst("2026-12-01")];
  assert.equal(computeDiaryStreak(dates, TODAY), 3);
});

test("今日まだ書いていなくても、昨日まで連続していればその日数を返す(0リセットしない)", () => {
  const dates = [jst("2026-12-02"), jst("2026-12-01")];
  assert.equal(computeDiaryStreak(dates, TODAY), 2);
});

test("途中が1日でも抜けていれば、そこで数えるのを止める", () => {
  const dates = [jst("2026-12-03"), jst("2026-12-01")]; // 12/02が無い
  assert.equal(computeDiaryStreak(dates, TODAY), 1);
});

test("記録が無ければ0", () => {
  assert.equal(computeDiaryStreak([], TODAY), 0);
});

test("同じ日に複数件あっても1日としてカウントする", () => {
  const dates = [jst("2026-12-03"), jst("2026-12-03"), jst("2026-12-02")];
  assert.equal(computeDiaryStreak(dates, TODAY), 2);
});

test("JST日付境界をまたぐUTC時刻でも正しく同じ日と判定する(UTC前日深夜でもJSTでは当日)", () => {
  // UTC 2026-12-02T15:30はJSTでは2026-12-03の0:30(当日)。
  const lateNightJst = new Date("2026-12-02T15:30:00.000Z");
  assert.equal(computeDiaryStreak([lateNightJst], TODAY), 1);
});
