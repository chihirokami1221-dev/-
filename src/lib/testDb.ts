import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";

// APIルートのテスト専用: ローカルのprisma/dev.dbから読み取り専用でスキーマ(CREATE TABLE/INDEX文)だけを
// 取り出し、テスト専用の一時SQLiteファイルに同じ構造だけを作る(データは一切コピーしない)。
// 本番Turso DB・既存のdev.dbには一切書き込まない。_prisma_migrationsは実行時のPrisma Clientには
// 不要なため作らない。
export interface TestDatabase {
  path: string;
  cleanup: () => void;
}

export function createTestDatabase(): TestDatabase {
  const devDbPath = path.join(__dirname, "..", "..", "prisma", "dev.db");
  const source = new DatabaseSync(devDbPath, { readOnly: true });
  let rows: { type: string; sql: string }[];
  try {
    rows = source
      .prepare(
        "SELECT type, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND type IN ('table','index') AND name != '_prisma_migrations'",
      )
      .all() as { type: string; sql: string }[];
  } finally {
    source.close();
  }

  // 外部キーが参照するテーブルより先に作成されるよう、テーブル→インデックスの順で実行する。
  const statements = [
    ...rows.filter((r) => r.type === "table").map((r) => r.sql),
    ...rows.filter((r) => r.type === "index").map((r) => r.sql),
  ];

  const tmpPath = path.join(os.tmpdir(), `growth-os-test-${crypto.randomUUID()}.db`);
  const target = new DatabaseSync(tmpPath);
  try {
    for (const sql of statements) {
      target.exec(sql);
    }
  } finally {
    target.close();
  }

  return {
    path: tmpPath,
    cleanup: () => {
      for (const suffix of ["", "-wal", "-shm", "-journal"]) {
        try {
          fs.unlinkSync(tmpPath + suffix);
        } catch {
          // 既に存在しない場合は無視する。
        }
      }
    },
  };
}
