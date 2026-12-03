import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

// Prismaの「更新・削除対象が既に存在しない」エラー(P2025)だけを、詳細を含まない
// 安全な404レスポンスに変換する。それ以外のエラー(内部情報を含む可能性がある)は
// nullを返し、呼び出し元がそのまま再スローする(フレームワーク側の既定処理に委ねる)。
export function notFoundResponseOrNull(error: unknown): NextResponse | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    return NextResponse.json({ error: "対象のデータが見つかりません。" }, { status: 404 });
  }
  return null;
}
