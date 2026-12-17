import { FEATURES } from "@/lib/features";

/**
 * Consumer-facing switch for the AI 烘焙小幫手.
 *
 * Mirrors group-buy-visibility.ts: hide, do not delete. The /ai and /ai-tools
 * pages and the CMS `ai_assistant` block all stay in place — they just have no
 * way in from the storefront while this is off. Flip FEATURES.aiAssistant back
 * to true to restore every entry point at once.
 */
export const AI_ASSISTANT_VISIBLE = FEATURES.aiAssistant;

/** Homepage CMS keys that belong to the AI assistant. */
export const HIDDEN_HOME_AI_KEYS = new Set<string>(["ai_assistant"]);

export function isAiConsumerHref(href: string | null | undefined): boolean {
  if (!href) return false;
  const path = (href.split("?")[0] ?? href).replace(/\/+$/, "") || "/";
  return path === "/ai" || path.startsWith("/ai/") || path === "/ai-tools";
}

/**
 * 只認得出 AI 小幫手自己的標籤，不是看到 AI 兩個字就擋。
 * 商品名、品牌名裡出現 AI 的情況不少，寬鬆比對會誤殺。
 */
export function isAiConsumerLabel(label: string | null | undefined): boolean {
  if (!label) return false;
  const text = label.trim();
  if (text.toUpperCase() === "AI") return true;
  if (/小幫手/.test(text)) return true;
  return /^AI\s*(助手|助理|烘焙|工具|找食譜)/i.test(text);
}

/**
 * Filter nav / menu link lists when the AI assistant is hidden.
 *
 * 欄位放寬成可為 null：有些清單是直接從資料庫列映射出來的，
 * href / label 會是 string | null，嚴格簽章會卡住。
 */
export function filterConsumerAiLinks<
  T extends { href?: string | null; label?: string | null; id?: string | null },
>(items: readonly T[]): T[] {
  if (AI_ASSISTANT_VISIBLE) return [...items];
  return items.filter((item) => {
    if (item.id === "ai" || item.id === "ai_tools" || item.id === "ai_assistant") {
      return false;
    }
    if (isAiConsumerHref(item.href)) return false;
    if (isAiConsumerLabel(item.label)) return false;
    return true;
  });
}

export function filterSideMenuSectionsForAiVisibility<
  T extends {
    items?: Array<{ href?: string | null; label?: string | null; id?: string | null }>;
  },
>(sections: T[]): T[] {
  if (AI_ASSISTANT_VISIBLE) return sections;
  return sections
    .map((section) => ({
      ...section,
      items: filterConsumerAiLinks(section.items ?? []),
    }))
    .filter((section) => (section.items?.length ?? 0) > 0);
}
