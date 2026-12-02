// Tursoダッシュボードの「Download/Export」機能でダウンロードしたSQLiteファイル(または
// 他の方法で取得した本番バックアップファイル)を検証するための、読み取り専用スクリプト。
// 対象ファイルは一切変更しない。
//
// 使い方:
//   node verify-sqlite-snapshot.cjs "C:\path\to\backup.db"
//
// 最後に RESULT=SUCCESS / RESULT=FAILURE を出力する。

const { DatabaseSync } = require("node:sqlite");

const TABLES = [
  "Category", "Event", "RoadmapItem", "KeyAction", "IndividualGoal",
  "DiaryEntry", "Achievement", "AchievementAxisLink", "TodayTask",
  "WeeklyTodoItem", "MarketValueScoreSnapshot", "MarketDataEntry", "Memo",
];

function main() {
  const targetPath = process.argv[2];
  if (!targetPath) {
    console.log("使い方: node verify-sqlite-snapshot.cjs <検証対象の.dbファイルパス>");
    console.log("RESULT=FAILURE");
    process.exitCode = 1;
    return;
  }

  let db;
  try {
    db = new DatabaseSync(targetPath, { readOnly: true });
  } catch (e) {
    console.log("ファイルを開けませんでした: " + e.message);
    console.log("RESULT=FAILURE");
    process.exitCode = 1;
    return;
  }

  let ok = true;

  const integrityCheck = db.prepare("PRAGMA integrity_check").all().map((r) => r.integrity_check);
  console.log("integrity_check: " + JSON.stringify(integrityCheck));
  if (integrityCheck.length !== 1 || integrityCheck[0] !== "ok") ok = false;

  const fkViolations = db.prepare("PRAGMA foreign_key_check").all();
  console.log("foreign_key_check violations: " + fkViolations.length);
  if (fkViolations.length > 0) ok = false;

  const existingTables = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma%' AND name NOT LIKE '_litestream%' AND name NOT LIKE 'libsql_%'")
    .all()
    .map((r) => r.name);
  const missing = TABLES.filter((t) => !existingTables.includes(t));
  console.log("期待する13テーブルのうち不足: " + JSON.stringify(missing));
  if (missing.length > 0) ok = false;

  console.log("--- 各テーブルの件数 ---");
  for (const t of TABLES) {
    if (existingTables.includes(t)) {
      const c = db.prepare(`SELECT COUNT(*) AS c FROM "${t}"`).get().c;
      console.log(`  ${t}: ${c}`);
    } else {
      console.log(`  ${t}: (テーブルなし)`);
    }
  }

  const weeklyTodoItemColumns = db.prepare("PRAGMA table_info('WeeklyTodoItem')").all().map((r) => r.name);
  const hasMemoColumn = weeklyTodoItemColumns.includes("memo");
  console.log("WeeklyTodoItem.memo列: " + (hasMemoColumn ? "あり" : "なし"));
  if (!hasMemoColumn) ok = false;

  db.close();

  console.log(ok ? "RESULT=SUCCESS" : "RESULT=FAILURE");
  if (!ok) process.exitCode = 1;
}

main();
