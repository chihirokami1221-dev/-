"use client";

// RootLayout自体(フォント・サイドバー等を含む)でエラーが起きた場合のみ使われる最終防衛線。
// RootLayoutが機能しない可能性があるため、Tailwindのクラスやカスタムフォントに依存せず、
// <html>/<body>を自前で描画し、インラインスタイルだけで組み立てる。
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ja">
      <body
        style={{
          margin: 0,
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f8fafc",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "16px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 380,
            padding: 24,
            borderRadius: 16,
            border: "1px solid #e2e8f0",
            backgroundColor: "#ffffff",
            textAlign: "center",
          }}
        >
          <h1 style={{ margin: "0 0 8px", fontSize: 18, fontWeight: 700, color: "#0f172a" }}>
            アプリにエラーが発生しました
          </h1>
          <p style={{ margin: "0 0 16px", fontSize: 14, color: "#64748b" }}>
            時間をおいてもう一度お試しください。
          </p>
          {error.digest && (
            <p style={{ margin: "0 0 16px", fontSize: 12, color: "#94a3b8" }}>エラーID: {error.digest}</p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              width: "100%",
              padding: "8px 16px",
              borderRadius: 8,
              backgroundColor: "#0f172a",
              color: "#ffffff",
              fontSize: 14,
              fontWeight: 500,
              border: "none",
              cursor: "pointer",
            }}
          >
            再試行
          </button>
        </div>
      </body>
    </html>
  );
}
