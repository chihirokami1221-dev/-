import Link from "next/link";

// 存在しないパスへのアクセス時に表示する404画面。RootLayout(サイドバー等)は保持されたまま、
// この部分だけが置き換わる。
export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-lg font-bold text-slate-900">ページが見つかりません</h1>
        <p className="mb-4 text-sm text-slate-500">
          お探しのページは存在しないか、移動した可能性があります。
        </p>
        <Link
          href="/"
          className="block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
        >
          ホームに戻る
        </Link>
      </div>
    </div>
  );
}
