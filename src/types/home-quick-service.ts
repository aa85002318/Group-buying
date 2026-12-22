import { APP_ROUTES, canonicalizeAppHref } from "@/lib/site-links";
import {
  GROUP_BUY_CONSUMER_VISIBLE,
  isGroupBuyConsumerHref,
  isGroupBuyConsumerLabel,
} from "@/lib/features/group-buy-visibility";
import {
  AI_ASSISTANT_VISIBLE,
  isAiConsumerHref,
  isAiConsumerLabel,
} from "@/lib/features/ai-visibility";

export type QuickServiceItem = {
  id: string;
  title: string;
  imageUrl: string;
  href: string;
  backgroundColor?: string;
  badge?: string | null;
  enabled: boolean;
  sortOrder: number;
};

export type MemberShortcutItem = {
  id: string;
  title: string;
  imageUrl: string;
  href: string;
  enabled: boolean;
  sortOrder: number;
};

export type HomeQuickServicesSettings = {
  enabled: boolean;
  title: string;
  subtitle: string;
  allServicesLabel: string;
  allServicesHref: string;
  items: QuickServiceItem[];
  memberCenterEnabled: boolean;
  memberCenterTitle: string;
  memberCenterSubtitle: string;
  memberCenterHref: string;
  memberCenterImageUrl: string;
  memberShortcuts: MemberShortcutItem[];
  /** 5:2 banner under member center */
  promoBannerEnabled: boolean;
  promoBannerImageUrl: string;
  promoBannerHref: string;
  promoBannerAlt: string;
};

const ICON = "/images/home/quick-services";

export const DEFAULT_QUICK_SERVICE_ITEMS: QuickServiceItem[] = [
  {
    id: "baking",
    title: "烘焙材料",
    imageUrl: `${ICON}/baking-materials.svg`,
    href: APP_ROUTES.shop,
    backgroundColor: "#FFF5CC",
    enabled: true,
    sortOrder: 10,
  },
  {
    id: "group-buy",
    title: "團購",
    imageUrl: `${ICON}/group-buy.svg`,
    href: "/group-buy",
    backgroundColor: "#FFE9E8",
    enabled: GROUP_BUY_CONSUMER_VISIBLE,
    sortOrder: 20,
  },
  {
    id: "recipes-videos",
    title: "食譜影音",
    imageUrl: `${ICON}/recipe-video.svg`,
    href: APP_ROUTES.recipes,
    backgroundColor: "#EAF6EE",
    enabled: true,
    sortOrder: 30,
  },
  {
    id: "ai",
    title: "AI 助手",
    imageUrl: `${ICON}/ai-assistant.svg`,
    href: APP_ROUTES.ai,
    backgroundColor: "#F1EDFF",
    enabled: AI_ASSISTANT_VISIBLE,
    sortOrder: 40,
  },
  {
    id: "member-gifts",
    title: "會員禮",
    imageUrl: `${ICON}/promotion.svg`,
    href: APP_ROUTES.memberBenefits,
    backgroundColor: "#FFF5CC",
    badge: null,
    enabled: true,
    sortOrder: 45,
  },
  {
    id: "promo",
    title: "優惠活動",
    imageUrl: `${ICON}/promotion.svg`,
    href: APP_ROUTES.promotions,
    backgroundColor: "#FFE9E7",
    badge: null,
    enabled: true,
    sortOrder: 50,
  },
  {
    id: "news",
    title: "最新消息",
    imageUrl: `${ICON}/latest-news.svg`,
    href: APP_ROUTES.news,
    backgroundColor: "#EAF4FF",
    enabled: true,
    sortOrder: 60,
  },
  {
    id: "more",
    title: "更多",
    imageUrl: `${ICON}/more.svg`,
    href: "#side-menu",
    backgroundColor: "#FFFFFF",
    enabled: true,
    sortOrder: 70,
  },
];

export const DEFAULT_MEMBER_SHORTCUT_ITEMS: MemberShortcutItem[] = [
  {
    id: "orders",
    title: "我的訂單",
    imageUrl: `${ICON}/shortcut-orders.svg`,
    href: APP_ROUTES.memberOrders,
    enabled: true,
    sortOrder: 10,
  },
  {
    id: "store-member",
    title: "門市會員",
    imageUrl: `${ICON}/shortcut-member.svg`,
    href: APP_ROUTES.memberBarcode,
    enabled: true,
    sortOrder: 20,
  },
  {
    id: "carrier",
    title: "發票載具",
    imageUrl: `${ICON}/shortcut-carrier.svg`,
    href: APP_ROUTES.memberCarrier,
    enabled: true,
    sortOrder: 30,
  },
];

export const DEFAULT_QUICK_SERVICES_SETTINGS: HomeQuickServicesSettings = {
  enabled: true,
  title: "常用服務",
  subtitle: "快速進入常用功能",
  allServicesLabel: "全部服務",
  allServicesHref: APP_ROUTES.member,
  items: DEFAULT_QUICK_SERVICE_ITEMS,
  memberCenterEnabled: true,
  memberCenterTitle: "會員中心",
  memberCenterSubtitle: "訂單、門市與載具管理",
  memberCenterHref: APP_ROUTES.member,
  memberCenterImageUrl: `${ICON}/member-avatar.svg`,
  memberShortcuts: DEFAULT_MEMBER_SHORTCUT_ITEMS,
  promoBannerEnabled: true,
  promoBannerImageUrl: "",
  promoBannerHref: APP_ROUTES.shop,
  promoBannerAlt: "精選活動",
};

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asBool(value: unknown, fallback = true): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Migrate legacy quick_entry.cards emoji format into circular service items. */
function migrateLegacyCards(raw: Record<string, unknown>): QuickServiceItem[] | null {
  if (!Array.isArray(raw.cards)) return null;
  const mapped = (raw.cards as Record<string, unknown>[])
    .filter((c) => {
      const id = asString(c.id);
      const variant = asString(c.variant);
      return id !== "member" && variant !== "member" && c.enabled !== false;
    })
    .map((c, index) => {
      const id = asString(c.id, `item-${index}`);
      const fallback = DEFAULT_QUICK_SERVICE_ITEMS.find((d) => d.id === id);
      return {
        id,
        title: asString(c.title, fallback?.title ?? "服務"),
        imageUrl: asString(c.imageUrl ?? c.image_url, fallback?.imageUrl ?? `${ICON}/more.svg`),
        href: asString(c.href, fallback?.href ?? "/"),
        backgroundColor: asString(
          c.backgroundColor ?? c.background_color ?? c.background,
          fallback?.backgroundColor ?? "#FFF5CC"
        ).startsWith("linear")
          ? fallback?.backgroundColor ?? "#FFF5CC"
          : asString(
              c.backgroundColor ?? c.background_color ?? c.background,
              fallback?.backgroundColor ?? "#FFF5CC"
            ),
        badge: null,
        enabled: c.enabled !== false,
        sortOrder: asNumber(c.sortOrder ?? c.sort_order, fallback?.sortOrder ?? (index + 1) * 10),
      } satisfies QuickServiceItem;
    });
  return mapped.length > 0 ? mapped : null;
}

export function parseQuickServicesSettings(
  raw: Record<string, unknown> | null | undefined
): HomeQuickServicesSettings {
  if (!raw) return { ...DEFAULT_QUICK_SERVICES_SETTINGS };

  const fromItems = Array.isArray(raw.items)
    ? (raw.items as Record<string, unknown>[]).map((item, index) => {
        const id = asString(item.id, `item-${index}`);
        const fallback = DEFAULT_QUICK_SERVICE_ITEMS.find((d) => d.id === id);
        return {
          id,
          title: asString(item.title ?? item.service_title, fallback?.title ?? "服務"),
          imageUrl: asString(
            item.imageUrl ?? item.image_url ?? item.service_image_url,
            fallback?.imageUrl ?? `${ICON}/more.svg`
          ),
          href: asString(item.href ?? item.service_href, fallback?.href ?? "/"),
          backgroundColor: asString(
            item.backgroundColor ?? item.background_color ?? item.service_background_color,
            fallback?.backgroundColor ?? "#FFF5CC"
          ),
          badge: null,
          enabled: item.enabled !== false && item.service_enabled !== false,
          sortOrder: asNumber(
            item.sortOrder ?? item.sort_order ?? item.service_sort_order,
            fallback?.sortOrder ?? (index + 1) * 10
          ),
        } satisfies QuickServiceItem;
      })
    : null;

  const items =
    fromItems && fromItems.length > 0
      ? fromItems
      : migrateLegacyCards(raw) ?? DEFAULT_QUICK_SERVICE_ITEMS;

  const shortcutsRaw = Array.isArray(raw.memberShortcuts)
    ? raw.memberShortcuts
    : Array.isArray(raw.member_shortcuts)
      ? raw.member_shortcuts
      : null;

  const memberShortcuts =
    shortcutsRaw && shortcutsRaw.length > 0
      ? (shortcutsRaw as Record<string, unknown>[]).map((item, index) => {
          const id = asString(item.id, `shortcut-${index}`);
          const fallback = DEFAULT_MEMBER_SHORTCUT_ITEMS.find((d) => d.id === id);
          return {
            id,
            title: asString(
              item.title ?? item.label ?? item.shortcut_title,
              fallback?.title ?? "快捷"
            ),
            imageUrl: asString(
              item.imageUrl ?? item.image_url ?? item.shortcut_image_url,
              fallback?.imageUrl ?? `${ICON}/shortcut-orders.svg`
            ),
            href: asString(item.href ?? item.shortcut_href, fallback?.href ?? APP_ROUTES.member),
            enabled: item.enabled !== false && item.shortcut_enabled !== false,
            sortOrder: asNumber(
              item.sortOrder ?? item.sort_order ?? item.shortcut_sort_order,
              fallback?.sortOrder ?? (index + 1) * 10
            ),
          } satisfies MemberShortcutItem;
        })
      : DEFAULT_MEMBER_SHORTCUT_ITEMS;

  return {
    enabled: asBool(raw.enabled, true),
    title: asString(raw.title ?? raw.section_title, DEFAULT_QUICK_SERVICES_SETTINGS.title),
    subtitle: asString(
      raw.subtitle ?? raw.section_subtitle,
      DEFAULT_QUICK_SERVICES_SETTINGS.subtitle
    ),
    allServicesLabel: asString(
      raw.allServicesLabel ?? raw.all_services_label,
      DEFAULT_QUICK_SERVICES_SETTINGS.allServicesLabel
    ),
    allServicesHref: asString(
      raw.allServicesHref ?? raw.all_services_href,
      DEFAULT_QUICK_SERVICES_SETTINGS.allServicesHref
    ),
    items,
    memberCenterEnabled: asBool(
      raw.memberCenterEnabled ?? raw.member_center_enabled,
      true
    ),
    memberCenterTitle: asString(
      raw.memberCenterTitle ?? raw.member_center_title,
      DEFAULT_QUICK_SERVICES_SETTINGS.memberCenterTitle
    ),
    memberCenterSubtitle: asString(
      raw.memberCenterSubtitle ?? raw.member_center_subtitle,
      DEFAULT_QUICK_SERVICES_SETTINGS.memberCenterSubtitle
    ),
    memberCenterHref: asString(
      raw.memberCenterHref ?? raw.member_center_href,
      DEFAULT_QUICK_SERVICES_SETTINGS.memberCenterHref
    ),
    memberCenterImageUrl: asString(
      raw.memberCenterImageUrl ?? raw.member_center_image_url,
      DEFAULT_QUICK_SERVICES_SETTINGS.memberCenterImageUrl
    ),
    memberShortcuts,
    promoBannerEnabled: asBool(
      raw.promoBannerEnabled ?? raw.promo_banner_enabled,
      DEFAULT_QUICK_SERVICES_SETTINGS.promoBannerEnabled
    ),
    promoBannerImageUrl: asString(
      raw.promoBannerImageUrl ?? raw.promo_banner_image_url,
      DEFAULT_QUICK_SERVICES_SETTINGS.promoBannerImageUrl
    ),
    promoBannerHref: asString(
      raw.promoBannerHref ?? raw.promo_banner_href,
      DEFAULT_QUICK_SERVICES_SETTINGS.promoBannerHref
    ),
    promoBannerAlt: asString(
      raw.promoBannerAlt ?? raw.promo_banner_alt,
      DEFAULT_QUICK_SERVICES_SETTINGS.promoBannerAlt
    ),
  };
}

export function listVisibleQuickServices(items: QuickServiceItem[]): QuickServiceItem[] {
  return items
    .filter((i) => i.enabled !== false)
    .filter((i) => i.id !== "store-map" && !/門市地圖|store-map/i.test(`${i.title} ${i.href}`))
    .filter((i) => {
      if (GROUP_BUY_CONSUMER_VISIBLE) return true;
      if (i.id === "group-buy" || i.id === "group_buy") return false;
      if (isGroupBuyConsumerHref(i.href) || isGroupBuyConsumerLabel(i.title)) return false;
      return true;
    })
    .filter((i) => {
      // CMS 也可能自己加一筆指到 /ai 的快捷服務，所以用 href / 標題再擋一次。
      if (AI_ASSISTANT_VISIBLE) return true;
      if (i.id === "ai" || i.id === "ai_assistant") return false;
      if (isAiConsumerHref(i.href) || isAiConsumerLabel(i.title)) return false;
      return true;
    })
    .map((i) => {
      if (i.id === "baking" || i.title === "烘焙材料") {
        return { ...i, href: APP_ROUTES.shop };
      }
      if (i.id === "promo" || i.title === "優惠活動") {
        return { ...i, href: APP_ROUTES.promotions };
      }
      if (i.id === "news" || i.title === "最新消息") {
        return { ...i, href: APP_ROUTES.news };
      }
      if (/shop\/categories/i.test(i.href)) {
        return { ...i, href: APP_ROUTES.shop };
      }
      return { ...i, href: canonicalizeAppHref(i.href) };
    })
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function listVisibleMemberShortcuts(
  items: MemberShortcutItem[]
): MemberShortcutItem[] {
  return items
    .filter((i) => i.enabled !== false)
    .map((i) =>
      i.id === "orders" || i.title === "團購訂單" ? { ...i, title: "我的訂單" } : i
    )
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}
