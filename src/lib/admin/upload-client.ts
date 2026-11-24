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
 * 自己的上限，留餘裕在平台的 ~4.5MB 之下。
 * 超過這個大小就不要送出去——送了也只是拿回一個看不懂的錯誤。
 */
export const MAX_PROXY_UPLOAD_BYTES = 4 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
  return `${Math.max(1, Math.round(bytes / 1024))}KB`;
}

/** 檔案是否超過「經由伺服器代傳」這條路的上限。 */
export function exceedsProxyUploadLimit(size: number): boolean {
  return size > MAX_PROXY_UPLOAD_BYTES;
}

/**
 * 上傳前的大小檢查。太大就回一句看得懂的訊息，null 代表可以送。
 * 回傳字串而不是 throw，是因為各個呼叫點處理錯誤的方式不一樣
 * （有的 alert、有的 setError、有的收集成清單）。
 */
export function uploadSizeError(file: { name?: string; size: number }): string | null {
  if (!exceedsProxyUploadLimit(file.size)) return null;
  const who = file.name ? `「${file.name}」` : "檔案";
  return (
    `${who} ${formatBytes(file.size)}，超過上傳上限 ${formatBytes(MAX_PROXY_UPLOAD_BYTES)}。` +
    `請先壓縮或縮小尺寸再上傳。`
  );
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
