import { getJstDateKey } from "@/lib/weekUtils";

// 日記を書いた日付の一覧(どのカテゴリーでもよい、1件でもあればその日は「記録した日」)から、
// 今日までの連続記録日数を数える。JST基準で日付を判定する(weekUtilsと同じ考え方)。
//
// 今日まだ記録していない場合は、今日の分はまだ記録する機会が残っているとみなし、
// 「昨日までの連続日数」を返す(今日1件も無い時点でいきなり0にリセットして表示すると、
// 日中にまだ何も書いていないだけで「継続が途切れた」ように見えてしまうため)。
export function computeDiaryStreak(entryDates: Date[], today: Date = new Date()): number {
  const dateKeys = new Set(entryDates.map((d) => getJstDateKey(d)));

  let cursor = today;
  if (!dateKeys.has(getJstDateKey(cursor))) {
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
  }

  let streak = 0;
  while (dateKeys.has(getJstDateKey(cursor))) {
    streak++;
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
  }
  return streak;
}
