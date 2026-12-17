import Link from "next/link";
import {
  Headphones,
  Newspaper,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { filterConsumerAiLinks } from "@/lib/features/ai-visibility";

type SecondaryService = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  iconClass: string;
  well: string;
  cardClass?: string;
};

// 型別標在陣列字面值上，推斷才不會在只有部分項目有 cardClass 時出錯。
const ALL_SECONDARY: SecondaryService[] = [
  {
    href: "/ai",
    title: "AI 烘焙助手",
    description: "不知道怎麼選？問問我",
    icon: Sparkles,
    iconClass: "text-brand-primary",
    well: "bg-surface",
    cardClass: "bg-ai-gradient",
  },
  {
    href: "/articles?category=%E6%9C%80%E6%96%B0%E6%B6%88%E6%81%AF",
    title: "最新消息",
    description: "新品與活動公告",
    icon: Newspaper,
    iconClass: "text-brand-primary",
    well: "bg-surface-yellow",
  },
  {
    href: "/articles?category=%E5%84%AA%E6%83%A0%E6%B4%BB%E5%8B%95",
    title: "優惠活動",
    description: "折扣與會員活動",
    icon: Newspaper,
    iconClass: "text-brand-primary",
    well: "bg-surface",
  },
  {
    href: "/support",
    title: "門市客服",
    description: "訂單與配送問題",
    icon: Headphones,
    iconClass: "text-brand-caramel",
    well: "bg-surface-peach",
  },
];

const SECONDARY: SecondaryService[] = filterConsumerAiLinks(ALL_SECONDARY);

/** Horizontal mini service cards — secondary hub entries */
export function SecondaryServiceScroller() {
  return (
    <section aria-label="更多服務">
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
        {SECONDARY.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex h-[76px] w-[158px] shrink-0 items-center gap-2.5 rounded-[20px] border border-border bg-surface px-3 shadow-soft transition",
                "hover:border-brand-peach hover:bg-peach-light active:bg-surface-peach",
                "md:h-auto md:min-h-[84px] md:w-auto md:hover:-translate-y-0.5 md:hover:shadow-lift",
                item.cardClass
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl",
                  item.well,
                  item.iconClass
                )}
              >
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-brand-caramel">
                  {item.title}
                </span>
                <span className="mt-0.5 block line-clamp-1 text-xs text-foreground-secondary">
                  {item.description}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
