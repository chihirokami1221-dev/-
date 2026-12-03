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

// Prismaの外部キー制約違反(P2003。存在しない関連ID(categoryId等)を指定した場合)を、
// 詳細を含まない安全な400レスポンスに変換する。それ以外のエラーはnullを返し、
// 呼び出し元がそのまま再スローする。
export function invalidReferenceResponseOrNull(error: unknown): NextResponse | null {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
    return NextResponse.json({ error: "指定された関連データ(カテゴリ等)が存在しません。" }, { status: 400 });
  }
  return null;
}
