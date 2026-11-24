import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/config";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * 圖片的「直傳」授權：發一組 signed upload URL，讓瀏覽器把檔案直接 PUT 到
 * Supabase storage，不經過我們的 serverless function。
 *
 * 為什麼需要：POST /api/admin/upload 是由伺服器代傳，而 Vercel 的 function
 * 請求上限約 4.5MB——所以那條路無論把 IMAGE_MAX_SIZE 寫成幾 MB，超過 4.5MB
 * 的圖片都到不了程式碼就被平台擋掉（回純文字 413）。把上限數字調大只會讓
 * 使用者在更後面才撞牆，不會真的能傳。
 *
 * 直傳繞過這個限制，真正的上限變成 bucket 自己的 file_size_limit。
 * 這個做法不是新發明——食譜大影片本來就是這樣傳的（recipes/[id]/media/signed-upload）。
 */

const ALLOWED_BUCKETS = ["product-images", "recipe-media", "cms-assets"] as const;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** bucket 的 file_size_limit 是 5MB，所以這是真正能成立的上限。 */
const IMAGE_MAX_SIZE = 5 * 1024 * 1024;

export async function POST(request: Request) {
  const { error: authError } = await requireRole([
    "admin",
    "content_editor",
    "customer_service",
    "store_staff",
  ]);
  if (authError) return authError;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "未設定 Supabase" }, { status: 503 });
  }

  let body: {
    bucket?: string;
    folder?: string;
    filename?: string;
    contentType?: string;
    size?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "無效的請求" }, { status: 400 });
  }

  const bucket = String(body.bucket ?? "product-images");
  const folder = String(body.folder ?? "");
  const contentType = String(body.contentType ?? "");
  const size = Number(body.size ?? 0);

  if (!ALLOWED_BUCKETS.includes(bucket as (typeof ALLOWED_BUCKETS)[number])) {
    return NextResponse.json({ error: "不支援的儲存桶" }, { status: 400 });
  }
  if (!ALLOWED_IMAGE_TYPES.includes(contentType)) {
    return NextResponse.json({ error: "僅支援 JPEG、PNG、WebP、GIF 圖片" }, { status: 400 });
  }
  if (!Number.isFinite(size) || size <= 0) {
    return NextResponse.json({ error: "缺少檔案大小" }, { status: 400 });
  }
  if (size > IMAGE_MAX_SIZE) {
    return NextResponse.json(
      { error: `圖片大小不可超過 ${IMAGE_MAX_SIZE / 1024 / 1024}MB` },
      { status: 400 }
    );
  }

  // 路徑由伺服器決定，不用客戶端傳來的檔名組路徑（避免路徑穿越）。
  const rawExt = String(body.filename ?? "").split(".").pop()?.toLowerCase() ?? "";
  const ext = /^[a-z0-9]{1,5}$/.test(rawExt) ? rawExt : "jpg";
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const path = folder ? `${folder.replace(/^\/+|\/+$/g, "")}/${safeName}` : safeName;

  const admin = createAdminClient();
  const { data: signed, error: signError } = await admin.storage
    .from(bucket)
    .createSignedUploadUrl(path);

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { error: signError?.message ?? "無法取得上傳授權" },
      { status: 500 }
    );
  }

  const { data: pub } = admin.storage.from(bucket).getPublicUrl(path);

  return NextResponse.json({
    signedUrl: signed.signedUrl,
    token: signed.token,
    path,
    bucket,
    url: pub.publicUrl,
  });
}
