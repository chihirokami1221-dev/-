"use client";

import { useEffect } from "react";
import Link from "next/link";

// ページ内で発生した例外を捕捉する境界。エラーの詳細(error.message)は、Prismaの内部情報等が
// 混入する可能性があるため画面に表示せず、Next.jsが本番ビルドで自動付与するdigest(ログ照合用の
// 短い識別子)だけを表示する。サイドバー等を含むRootLayout自体は保持されたまま、この部分だけが置き換わる。
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-bold text-slate-900">問題が発生しました</h1>
        <p className="mb-4 text-sm text-slate-500">
          一時的な不具合の可能性があります。もう一度お試しいただくか、ホームに戻ってください。
        </p>
        {error.digest && <p className="mb-4 text-xs text-slate-400">エラーID: {error.digest}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            再試行
          </button>
          <Link
            href="/"
            className="flex-1 rounded-lg border border-slate-300 px-4 py-2 text-center text-sm font-medium text-slate-700"
          >
            ホームに戻る
          </Link>
        </div>
      </div>
    </div>
  );
}
