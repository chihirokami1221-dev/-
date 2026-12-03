import { prisma } from "@/lib/prisma";
import { connection } from "next/server";
import { computeWeeklyDiaryProgress } from "@/lib/weeklyDiaryProgress";
import { computeMarketValue } from "@/lib/marketValue/score";
import { evaluateStage } from "@/lib/marketValue/stages";
import { Card } from "@/components/ui/Card";
import { ProgressRingChart } from "@/components/dashboard/ProgressRingChart";
import { MarketValueCard } from "@/components/dashboard/MarketValueCard";
import { WeeklyTodoList } from "@/components/dashboard/WeeklyTodoList";
import { RecommendedTasks } from "@/components/dashboard/RecommendedTasks";
import { DailyPhilosophyQuote } from "@/components/dashboard/DailyPhilosophyQuote";
import { DailyEnglishWord } from "@/components/dashboard/DailyEnglishWord";
import { TodayBookRecommendation } from "@/components/dashboard/TodayBookRecommendation";
import { RevenueSummaryCard } from "@/components/dashboard/RevenueSummaryCard";
import { DiaryStreakBanner } from "@/components/dashboard/DiaryStreakBanner";
import { getStartOfWeek } from "@/lib/weekUtils";
import { ensureTodayArchived } from "@/lib/dailyArchive";
import { monthStartOfDate } from "@/lib/monthOptions";
import { computeRevenueSummary } from "@/lib/revenueSummary";
import { computeDiaryStreak } from "@/lib/diaryStreak";

export default async function DashboardPage() {
  await connection();

  const now = new Date();
  const weeklyTodoStart = getStartOfWeek(now);
  const currentMonthStart = monthStartOfDate(now);

  // 以下はすべて互いに依存しないクエリ(計算)のため、直列に待たず並列実行する。
  // Turso(リモートDB)は1往復ごとにネットワーク遅延が発生するため、ここを直列にすると
  // ページ表示が往復回数分だけ線形に遅くなる(実際に発生した遅延の主要因)。
  const [
    categories,
    marketValueData,
    latestSnapshot,
    weeklyTodos,
    linkableRoadmapItems,
    linkableGoals,
    recommendedGoals,
    diaryDates,
  ] = await Promise.all([
    prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
    computeMarketValue(),
    prisma.marketValueScoreSnapshot.findFirst({ orderBy: { computedAt: "desc" } }),
    prisma.weeklyTodoItem.findMany({
      where: { weekStart: weeklyTodoStart },
      include: {
        roadmapItem: { select: { id: true, title: true, categoryId: true } },
        individualGoal: { select: { id: true, title: true, categoryId: true } },
      },
      orderBy: [{ dayOfWeek: "asc" }, { isDone: "asc" }, { createdAt: "asc" }],
    }),
    prisma.roadmapItem.findMany({
      where: { status: { not: "DONE" } },
      select: { id: true, title: true, categoryId: true },
      orderBy: { title: "asc" },
    }),
    prisma.individualGoal.findMany({
      where: { syncDeleted: false, status: { not: "DONE" } },
      select: { id: true, title: true, categoryId: true },
      orderBy: { title: "asc" },
    }),
    // 期限つきだけでなく、期限が無くても「今月が対象月」の優先度「高」の目標も、おすすめタスクに含める
    // (ロードマップの重点行動から自動生成された目標は期限が入らない仕様のため)。
    prisma.individualGoal.findMany({
      where: {
        syncDeleted: false,
        status: { not: "DONE" },
        priority: "HIGH",
        OR: [{ dueDate: { not: null } }, { targetMonth: currentMonthStart }],
      },
      select: { id: true, title: true, categoryId: true, dueDate: true },
      orderBy: [{ dueDate: "asc" }],
    }),
    // 連続記録日数の算出用(件数が少ない個人用アプリのため、全件取得で十分軽量)。
    prisma.diaryEntry.findMany({ select: { date: true } }),
  ]);

  const stageEval = evaluateStage(marketValueData);
  const diaryStreak = computeDiaryStreak(diaryDates.map((d) => d.date), now);

  // categoriesの取得後でなければ計算できないもの(progresses・ensureTodayArchived・revenueSummary)。
  const progresses = await Promise.all(categories.map((c) => computeWeeklyDiaryProgress(c.id)));
  const [, revenueSummary] = await Promise.all([
    ensureTodayArchived(categories, progresses),
    computeRevenueSummary(categories.map((c) => ({ id: c.id, label: c.label, color: c.color }))),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-slate-900">ダッシュボード</h1>

      <DiaryStreakBanner streak={diaryStreak} />

      {/* 3枚とも縦に積むと、本来の目的(進捗・ToDo)に到達する前の縦スクロールが長くなるため、
          広い画面では横に並べて初見の情報量を抑える(狭い画面では従来通り縦に積む)。 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <DailyPhilosophyQuote />
        <DailyEnglishWord />
        <TodayBookRecommendation categories={categories} progresses={progresses} />
      </div>

      <Card className="border-emerald-100 bg-gradient-to-br from-emerald-50/80 via-white to-lime-50 shadow-[0_20px_45px_rgba(16,185,129,0.08)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-700">3領域の進捗(今週)</h2>
            <p className="mt-1 text-xs text-slate-500">今週(月〜日)、その領域で日記を書いた日数 ÷ 7日。週が変わると自動でリセットされます。</p>
          </div>
          <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold text-emerald-700">🌱 成長中</span>
        </div>
        <div className="flex flex-wrap justify-around gap-6">
          {categories.map((c, i) => (
            <ProgressRingChart
              key={c.id}
              value={progresses[i].progressPercent}
              color={c.color}
              label={c.label}
              categoryId={c.id}
            />
          ))}
        </div>
      </Card>

      <MarketValueCard
        score={marketValueData.normalizedScore}
        previousScore={latestSnapshot?.totalScore ?? null}
        stageLevel={stageEval.currentLevel}
        stageTitle={stageEval.currentTitle}
        nextStageTitle={stageEval.nextStage?.title ?? null}
      />

      <RevenueSummaryCard summary={revenueSummary} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
        <Card>
          <h2 className="mb-4 text-sm font-semibold text-slate-600">ウィークリーToDo</h2>
          <WeeklyTodoList
            initialItems={weeklyTodos}
            roadmapItems={linkableRoadmapItems}
            individualGoals={linkableGoals}
            categories={categories}
          />
        </Card>
        <Card className="border-amber-100 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/40">
          <RecommendedTasks
            categories={categories.map((c) => ({ id: c.id, label: c.label, color: c.color }))}
            goals={recommendedGoals.map((g) => ({
              id: g.id,
              title: g.title,
              categoryId: g.categoryId,
              dueDate: g.dueDate ? g.dueDate.toISOString() : null,
            }))}
          />
        </Card>
      </div>
    </div>
  );
}
