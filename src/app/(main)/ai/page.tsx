import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AI_ASSISTANT_VISIBLE } from "@/lib/features/ai-visibility";
import { APP_ROUTES } from "@/lib/site-links";
import { AiPageClient } from "./AiPageClient";

export const metadata: Metadata = {
  title: "AI 烘焙助手｜CHIMEIDIY",
  description: "材料推薦、份量換算與烘焙問題協助",
};

export default function AiPage() {
  // 關閉時連直接輸入網址或舊連結都進不來。
  // 這裡用 redirect（307 暫時導向）而不是 permanentRedirect（308）：
  // 308 會被瀏覽器長期快取，之後把 FEATURES.aiAssistant 打開也救不回來。
  if (!AI_ASSISTANT_VISIBLE) redirect(APP_ROUTES.home);
  return <AiPageClient />;
}
