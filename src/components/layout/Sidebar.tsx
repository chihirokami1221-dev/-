"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

type IconName =
  | "home"
  | "diary"
  | "memo"
  | "roadmap"
  | "goal"
  | "trophy"
  | "chart"
  | "radar"
  | "briefcase"
  | "chat";

// アイコンライブラリを追加せず、既存のCSS(Tailwind)だけで表現できる最小限のインラインSVGを自前で用意する
// (DailyPhilosophyQuote等で既に使っているstroke currentColorのアウトラインスタイルに合わせる)。
const ICON_PATHS: Record<IconName, React.ReactNode> = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10" />,
  diary: <path d="M5 4h10a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2V4Zm0 0v16M8.5 8.5h5M8.5 12h5" />,
  memo: <path d="M6 3h9l3 3v15H6Zm9 0v3h3M9.5 11h5M9.5 15h5" />,
  roadmap: <path d="M4 6.5 9 4.5l6 2 5-2v14l-5 2-6-2-5 2ZM9 4.5v14M15 6.5v14" />,
  goal: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  trophy: <path d="M8 4h8v4a4 4 0 0 1-8 0Zm-2 .5H4.5A2 2 0 0 0 6.5 8M18 4.5h1.5A2 2 0 0 1 17.5 8M10 16h4M11 16v3.5h2V16M9 20h6" />,
  chart: <path d="M4.5 19.5v-9M10.5 19.5V4.5M16.5 19.5v-6.5M4 19.5h16" />,
  radar: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M12 4.5v15M4.5 12h15" />
    </>
  ),
  briefcase: <path d="M4 8.5h16v10H4Zm5-1.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1M4 13h16" />,
  chat: <path d="M4.5 5.5h15v10H9.5L5.5 19V15.5h-1Z" />,
};

function NavIcon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICON_PATHS[name]}
    </svg>
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

interface NavGroup {
  label: string | null;
  items: NavItem[];
}

// フラットな10項目の一覧だと、ひと目でどこに何があるか把握しづらいため、
// 役割ごとに小さくグルーピングする(リンク先・挙動は従来通り変更しない)。
const NAV_GROUPS: NavGroup[] = [
  { label: null, items: [{ href: "/", label: "ダッシュボード", icon: "home" }] },
  {
    label: "記録する",
    items: [
      { href: "/diary", label: "日記", icon: "diary" },
      { href: "/memo", label: "メモ", icon: "memo" },
    ],
  },
  {
    label: "成長を管理する",
    items: [
      { href: "/roadmap", label: "ロードマップ", icon: "roadmap" },
      { href: "/goals", label: "個別目標", icon: "goal" },
      { href: "/achievements", label: "実績データベース", icon: "trophy" },
    ],
  },
  {
    label: "市場価値を見る",
    items: [
      { href: "/market-value", label: "市場価値ステージ", icon: "chart" },
      { href: "/market-value/axes", label: "市場価値5軸", icon: "radar" },
      { href: "/market-value/market-data", label: "市場データ", icon: "briefcase" },
    ],
  },
  { label: null, items: [{ href: "/chat", label: "AIチャット", icon: "chat" }] },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white px-3 py-3 md:h-full md:w-56 md:border-b-0 md:border-r md:px-4 md:py-6">
      <div className="mb-2 px-2 text-lg font-bold text-slate-900 md:mb-6">成長OS</div>
      <nav className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:gap-4 md:overflow-x-visible md:pb-0">
        {NAV_GROUPS.map((group, i) => (
          <div key={i} className="flex gap-1 md:flex md:flex-col md:gap-1">
            {group.label && (
              <div className="hidden px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 md:block">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <NavIcon name={item.icon} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
        <button
          type="button"
          onClick={handleLogout}
          className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
        >
          ログアウト
        </button>
      </nav>
    </aside>
  );
}
