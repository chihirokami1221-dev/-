import Link from "next/link";
import { Card } from "@/components/ui/Card";

// 「成長の実感」を可視化するための、日記の連続記録日数バッジ。
// 今日まだ記録が無い場合は0を強調表示せず、記録を促す導線だけ出す(computeDiaryStreak参照)。
export function DiaryStreakBanner({ streak }: { streak: number }) {
  if (streak <= 0) {
    return (
      <Card className="border-orange-100 bg-gradient-to-br from-orange-50/80 via-white to-amber-50/60">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-slate-800">今日はまだ日記を書いていません</p>
            <p className="mt-1 text-xs text-slate-500">1行だけでも記録すると、継続が始まります。</p>
          </div>
          <Link
            href="/diary/new"
            className="shrink-0 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white"
          >
            今日を記録する
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <Card className="border-orange-100 bg-gradient-to-br from-orange-50/80 via-white to-amber-50/60">
      <div className="flex items-center gap-3">
        <span className="text-3xl" aria-hidden="true">
          🔥
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-800">
            <span className="text-lg font-bold text-orange-600">{streak}</span>日連続で日記を記録中
          </p>
          <p className="mt-0.5 text-xs text-slate-500">この調子で続けましょう。</p>
        </div>
      </div>
    </Card>
  );
}
