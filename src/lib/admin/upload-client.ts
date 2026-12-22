/**
 * 後台上傳的共用前端工具。
 *
 * 為什麼需要這支：Vercel 的 serverless function 請求上限約 4.5MB。超過的話，
 * 請求在我們的程式碼執行之前就被平台擋掉，回來的是**純文字**的 413
 * （"Request Entity Too Large / FUNCTION_PAYLOAD_TOO_LARGE"），不是 JSON。
 * 前端只要直接 res.json()，就會丟出
 *   Unexpected token 'R', "Request En"... is not valid JSON
 * 使用者看到這串完全無法判斷是「檔案太大」。
 *
 * 後台原本有 14 個上傳點各自寫 `await res.json()`，全部都有這個問題，
 * 所以集中成一份，避免再長出第 15 個。
 */

/**
 * 上傳 API 的回應形狀各不相同（url / media / results / error…）。
 * 原本各處是用 res.json()，回傳 any；這裡沿用同樣的寬鬆型別，
 * 才不會為了換一個解析函式就要去改十幾個呼叫點的型別。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UploadResponseData = Record<string, any>;

/**
 * 「經由伺服器代傳」這條路的上限，留餘裕在平台的 ~4.5MB 之下。
 * 超過這個大小就不要用代傳——送了也只是拿回一個看不懂的 413。
 */
export const MAX_PROXY_UPLOAD_BYTES = 4 * 1024 * 1024;

/**
 * 圖片真正的上限：bucket 自己的 file_size_limit。
 * 超過 MAX_PROXY_UPLOAD_BYTES 的檔案會改走 signed URL 直傳，繞過平台限制，
 * 所以這個數字是做得到的，不是寫爽的。
 */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

/** 檔案是否超過「經由伺服器代傳」這條路的上限（超過就該改走直傳）。 */
export function exceedsProxyUploadLimit(size: number): boolean {
  return size > MAX_PROXY_UPLOAD_BYTES;
}

/**
 * 上傳前的大小檢查。太大就回一句看得懂的訊息，null 代表可以送。
 * 回傳字串而不是 throw，是因為各個呼叫點處理錯誤的方式不一樣
 * （有的 alert、有的 setError、有的收集成清單）。
 */
export function uploadSizeError(
  file: { name?: string; size: number },
  limit: number = MAX_IMAGE_BYTES
): string | null {
  if (file.size <= limit) return null;
  const who = file.name ? `「${file.name}」` : "檔案";
  return (
    `${who} ${formatBytes(file.size)}，超過上傳上限 ${formatBytes(limit)}。` +
    `請先壓縮或縮小尺寸再上傳。`
  );
}

/**
 * 上傳一張圖片，自動選路：
 *   ≤4MB  → POST /api/admin/upload（伺服器代傳，沿用既有行為與媒體庫註冊）
 *   >4MB  → 先要一組 signed URL，再由瀏覽器直接 PUT 到 storage，繞過
 *           Vercel 約 4.5MB 的請求上限
 *
 * 兩條路都回傳 { url }，所以呼叫端不需要知道走了哪一條。
 */
export async function uploadImage(
  file: File,
  options: { bucket?: string; folder?: string; extraFields?: Record<string, string> } = {}
): Promise<{ url: string; path?: string; viaSignedUpload: boolean }> {
  const sizeError = uploadSizeError(file);
  if (sizeError) throw new Error(sizeError);

  const bucket = options.bucket ?? "product-images";
  const folder = options.folder ?? "";

  if (!exceedsProxyUploadLimit(file.size)) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("bucket", bucket);
    fd.append("folder", folder);
    for (const [k, v] of Object.entries(options.extraFields ?? {})) fd.append(k, v);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await readUploadResponseOrThrow(res);
    if (!data.url) throw new Error("上傳成功但沒有取得網址");
    return { url: data.url as string, viaSignedUpload: false };
  }

  // 大檔：直傳。
  const initRes = await fetch("/api/admin/upload/signed", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket,
      folder,
      filename: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });
  const init = await readUploadResponseOrThrow(initRes, "無法取得上傳授權");

  const put = await fetch(init.signedUrl as string, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!put.ok) {
    throw new Error(`直傳失敗（${put.status}）。檔案可能超過儲存空間上限。`);
  }

  const url = init.url as string;

  // 代傳那條路是由 /api/admin/upload 幫忙登記媒體庫的，直傳繞過了它。
  // 這裡補登記，否則同一個欄位上傳小圖會進媒體庫、大圖不會，行為不一致。
  const registerFlag = options.extraFields?.register_library ?? "1";
  if (registerFlag !== "0" && registerFlag !== "false") {
    try {
      await fetch("/api/admin/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file_url: url,
          file_name: file.name,
          mime_type: file.type,
          file_size: file.size,
          folder,
          alt_text: options.extraFields?.alt_text ?? null,
        }),
      });
    } catch {
      // 登記失敗不該讓已經上傳成功的圖片變成「上傳失敗」。
    }
  }

  return { url, path: init.path as string, viaSignedUpload: true };
}

/**
 * 安全地解析上傳／API 回應。
 *
 * 平台層的錯誤（413、502、閘道逾時）回的不是 JSON，直接 res.json() 會把真正的
 * 原因蓋掉，變成看不懂的解析錯誤。這裡先讀成文字再嘗試解析，失敗時依狀態碼
 * 給一句人看得懂的話。
 */
export async function readUploadResponse<T = UploadResponseData>(
  res: Response
): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    if (res.status === 413) {
      throw new Error(
        `檔案太大，伺服器拒絕接收（上限約 ${formatBytes(MAX_PROXY_UPLOAD_BYTES)}）。請壓縮後再試。`
      );
    }
    if (res.status === 504 || res.status === 502) {
      throw new Error(`上傳逾時（HTTP ${res.status}），請稍後再試或改用較小的檔案。`);
    }
    throw new Error(`上傳失敗（HTTP ${res.status}）。${raw.slice(0, 80)}`);
  }
}

/**
 * 讀取回應並在失敗時丟出伺服器給的訊息。
 * 大多數呼叫點要的就是這個行為。
 */
export async function readUploadResponseOrThrow<T = UploadResponseData>(
  res: Response,
  fallbackMessage = "上傳失敗"
): Promise<T> {
  const data = await readUploadResponse<T>(res);
  if (!res.ok) throw new Error((data as { error?: string })?.error ?? fallbackMessage);
  return data;
}
