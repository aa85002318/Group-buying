"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProductAdvancedSettings } from "@/components/admin/products/ProductAdvancedSettings";
import { ProductBasicInfo } from "@/components/admin/products/ProductBasicInfo";
import { ProductDescription } from "@/components/admin/products/ProductDescription";
import { DuplicateProductModal, type DuplicateOptions } from "@/components/admin/products/DuplicateProductModal";
import { ProductFormHeader } from "@/components/admin/products/ProductFormHeader";
import { ProductQuickSettings } from "@/components/admin/products/ProductQuickSettings";
import { ProductSpecBuilder } from "@/components/admin/products/ProductSpecBuilder";
import { ProductImageManager } from "@/components/admin/v2/ProductImageManager";
import { Button } from "@/components/ui/button";
import {
  emptyProductFormV2,
  formV2ToPayload,
  generateDatedProductSku,
  productToFormV2,
  validateProductFormDraftFields,
  validateProductFormPublishFields,
  type AdminProductFormV2,
  type ProductFormFieldErrors,
} from "@/lib/admin/product-form-v2";
import { inferGroupsFromLegacyVariants } from "@/lib/admin/product-variant-matrix";
import { mergeMainGalleryToImages } from "@/lib/products/product-images";
import type { GroupBuyCategory, ProductCategory, Store } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const WIZARD_STEPS = [
  { id: "basic", label: "基本資訊" },
  { id: "specs", label: "商品規格" },
  { id: "media", label: "圖片與內容" },
  { id: "other", label: "其他設定" },
  { id: "done", label: "完成" },
] as const;

const BRAND = "#FFE149";
const NAVY = "#153E73";

type Brand = { id: string; name: string };
type Supplier = { id: string; name: string };

type Props = {
  mode: "create" | "edit";
  productId?: string;
  groupBuy?: boolean;
};

function snapshot(form: AdminProductFormV2) {
  return JSON.stringify(form);
}

export function ProductForm({ mode, productId, groupBuy = false }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<AdminProductFormV2>(() => {
    const base = emptyProductFormV2();
    return groupBuy ? { ...base, is_group_buy: true } : base;
  });
  const baseline = useRef(snapshot(form));
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [groupBuyCategories, setGroupBuyCategories] = useState<GroupBuyCategory[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProductFormFieldErrors>({});
  const [layoutMode, setLayoutMode] = useState<"quick" | "full" | "wizard">("wizard");
  const [wizardStep, setWizardStep] = useState(0);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [autoSaveLabel, setAutoSaveLabel] = useState<string | undefined>();
  const [meta, setMeta] = useState<{ created_at?: string; updated_at?: string }>({});
  const [notFound, setNotFound] = useState(false);
  // 這個環境的資料庫有沒有 sales_mode 欄位。沒有的話「銷售方式」存不進去，
  // 所以要讓那一段自己說明白，而不是看起來能按、按了沒反應。
  const [salesModeSupported, setSalesModeSupported] = useState(true);

  const dirty = snapshot(form) !== baseline.current;
  const patch = useCallback((partial: Partial<AdminProductFormV2>) => {
    setForm((prev) => ({ ...prev, ...partial }));
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/admin/categories?catalog=baking-materials").then((r) => r.json()),
      fetch("/api/admin/categories").then((r) => r.json()),
      fetch("/api/stores").then((r) => r.json()),
      fetch("/api/admin/brands").then((r) => r.json()),
      fetch("/api/admin/suppliers").then((r) => r.json()),
      fetch("/api/admin/group-buy-categories").then((r) => r.json()),
      // 編輯模式原本是抓「全部商品」再用 find() 挑出這一筆——正式站 17,040 筆、
      // 41MB，光下載就要好幾分鐘。改打單筆端點，回傳的欄位和原本一樣。
      mode === "edit" && productId
        ? fetch(`/api/admin/products/${productId}`).then((r) => r.json())
        : Promise.resolve(null),
      fetch("/api/admin/products/capabilities")
        .then((r) => r.json())
        .catch(() => null),
    ])
      .then(([bakingRes, allCatRes, storeRes, brandRes, supplierRes, gbCatRes, productRes, capsRes]) => {
        // 問不到就當作支援，不要因為一次網路抽風就把功能藏起來。
        setSalesModeSupported(capsRes?.sales_mode !== false);
        const merged = new Map<string, ProductCategory>();
        for (const c of [
          ...((bakingRes.categories ?? []) as ProductCategory[]),
          ...((allCatRes.categories ?? []) as ProductCategory[]),
        ]) {
          merged.set(c.id, c);
        }
        setCategories(Array.from(merged.values()));
        setStores(storeRes.stores ?? []);
        setBrands(brandRes.brands ?? []);
        setSuppliers(supplierRes.suppliers ?? []);
        setGroupBuyCategories(gbCatRes.categories ?? []);
        if (mode === "edit" && productId) {
          const product = productRes?.product ?? null;
          if (!product) {
            setNotFound(true);
            return;
          }
          const next = productToFormV2(product);
          if (!next.option_groups.length && next.variants.length) {
            next.option_groups = inferGroupsFromLegacyVariants(next.variants);
          }
          setForm(next);
          baseline.current = snapshot(next);
          setMeta({ created_at: product.created_at, updated_at: product.updated_at });
        } else {
          baseline.current = snapshot(form);
        }
      })
      .catch(() => setToast("商品資料載入失敗"))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, productId]);

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = "商品資料尚未儲存，確定要離開嗎？";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  useEffect(() => {
    if (mode !== "edit" || form.status !== "draft" || !dirty || !productId) return;
    const t = setInterval(async () => {
      if (snapshot(form) === baseline.current) return;
      setAutoSaveLabel("正在儲存...");
      try {
        await persist(form, "draft");
        const now = new Date();
        setAutoSaveLabel(`已自動儲存 ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
      } catch {
        setAutoSaveLabel(undefined);
      }
    }, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, dirty, form.status, mode, productId]);

/**
 * Vercel 的 serverless function 請求上限約 4.5MB。超過的話請求在進到我們的程式碼
 * 之前就被平台擋掉，回來的是純文字的 413（"Request Entity Too Large"），
 * 而不是 JSON。前端若直接 res.json() 就會丟出
 * 「Unexpected token 'R', "Request En"... is not valid JSON」——
 * 使用者只看到這串看不懂的訊息，完全不知道是商品內容太大。
 *
 * 留 4MB 的餘裕當自己的上限，錯誤訊息由我們自己給，並指出是哪個欄位撐大的。
 */
const MAX_PRODUCT_PAYLOAD_BYTES = 4 * 1024 * 1024;

function formatMb(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

function assertPayloadWithinLimit(serialized: string, form: AdminProductFormV2) {
  const bytes = new Blob([serialized]).size;
  if (bytes <= MAX_PRODUCT_PAYLOAD_BYTES) return;

  // 最常見的原因：把截圖直接貼進商品描述，瀏覽器會內嵌成 base64。
  const richBytes = new Blob([form.rich_description ?? ""]).size;
  const embedded = (form.rich_description ?? "").match(/src\s*=\s*("|')?\s*data:/gi)?.length ?? 0;

  if (embedded > 0) {
    throw new Error(
      `商品內容太大（${formatMb(bytes)}），無法儲存。\n\n` +
        `商品描述裡有 ${embedded} 張「直接貼上的圖片」，它們是整張圖內嵌在文字裡（約 ${formatMb(richBytes)}）。\n` +
        `請把這些圖片刪掉，改用編輯器工具列的「插入圖片」上傳。`
    );
  }
  throw new Error(
    `商品內容太大（${formatMb(bytes)}，上限 ${formatMb(MAX_PRODUCT_PAYLOAD_BYTES)}），無法儲存。\n` +
      `請縮減商品描述或圖片數量後再試。`
  );
}

/**
 * 安全地解析回應：平台層的錯誤（413、502、閘道逾時…）回的不是 JSON，
 * 直接 res.json() 會把真正的原因蓋掉，變成看不懂的解析錯誤。
 */
async function readJsonOrThrow(res: Response): Promise<{ error?: string; product?: { id: string } }> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as { error?: string; product?: { id: string } };
  } catch {
    if (res.status === 413) {
      throw new Error("商品內容太大，伺服器拒絕接收。請縮減商品描述或圖片數量後再試。");
    }
    throw new Error(`儲存失敗（HTTP ${res.status}）。${raw.slice(0, 80)}`);
  }
}

  const persist = async (
    next: AdminProductFormV2,
    status: AdminProductFormV2["status"],
    options?: { forceCreate?: boolean }
  ) => {
    const payload = formV2ToPayload({ ...next, status, is_group_buy: groupBuy ? true : next.is_group_buy });
    const isCreate = Boolean(options?.forceCreate) || mode === "create";
    const body = isCreate
      ? groupBuy
        ? { ...payload, is_group_buy: true, publish_group_buy: status === "active", channels: ["group_buy", "website"] }
        : payload
      : { id: productId, ...payload };

    const serialized = JSON.stringify(body);
    assertPayloadWithinLimit(serialized, next);

    const res = await fetch("/api/admin/products", {
      method: isCreate ? "POST" : "PUT",
      headers: { "Content-Type": "application/json" },
      body: serialized,
    });
    const data = await readJsonOrThrow(res);
    if (!res.ok) throw new Error(data.error ?? "儲存失敗");
    if (!isCreate) return productId as string;
    const newId = data.product?.id;
    if (!newId) throw new Error("商品已建立，但沒有取得商品 ID，請重新整理列表確認。");
    return newId;
  };

  const saveManual = async () => {
    const keepPublished = form.status === "active";
    const next = keepPublished ? form : { ...form, status: "draft" as const };
    const fieldErrors = keepPublished
      ? validateProductFormPublishFields(next)
      : validateProductFormDraftFields(next);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const id = await persist(next, next.status);
      setForm(next);
      baseline.current = snapshot(next);
      setToast("商品已儲存");
      if (mode === "create") router.push(`/admin/products/${id}/edit`);
    } catch (e) {
      setToast(`商品儲存失敗${e instanceof Error ? `：${e.message}` : ""}`);
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    const next = { ...form, status: "active" as const };
    const fieldErrors = validateProductFormPublishFields(next);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const id = await persist(next, "active");
      setForm(next);
      baseline.current = snapshot(next);
      setToast(mode === "edit" && form.status === "active" ? "商品已儲存" : "商品已成功上架");
      if (mode === "create") router.push(`/admin/products/${id}/edit`);
    } catch (e) {
      setToast(`商品儲存失敗${e instanceof Error ? `：${e.message}` : ""}`);
    } finally {
      setSaving(false);
    }
  };

  const preview = () => {
    if (mode === "edit" && productId) {
      window.open(`/shop/products/${productId}`, "_blank");
      return;
    }
    setToast("請先儲存商品後再預覽");
  };

  const clone = async (opts: DuplicateOptions) => {
    const src = emptyProductFormV2();
    const next: AdminProductFormV2 = {
      ...src,
      status: "draft",
      sku: opts.sku && form.sku ? `${form.sku}-COPY` : generateDatedProductSku(),
      name: opts.name ? `${form.name}（副本）` : "",
      subtitle: opts.content ? form.subtitle : "",
      price: opts.price ? form.price : "",
      original_price: opts.price ? form.original_price : "",
      live_price: opts.price ? form.live_price : "",
      vip_price: opts.price ? form.vip_price : "",
      cost_price: opts.price ? form.cost_price : "",
      category_ids: opts.categories ? form.category_ids : [],
      ship_home: opts.shipping ? form.ship_home : src.ship_home,
      ship_cvs: opts.shipping ? form.ship_cvs : src.ship_cvs,
      ship_store_pickup: opts.shipping ? form.ship_store_pickup : src.ship_store_pickup,
      temp_ambient: opts.shipping ? form.temp_ambient : src.temp_ambient,
      temp_chilled: opts.shipping ? form.temp_chilled : src.temp_chilled,
      temp_frozen: opts.shipping ? form.temp_frozen : src.temp_frozen,
      rich_description: opts.content ? form.rich_description : "",
      product_info: opts.content ? form.product_info : "",
      specifications: opts.content ? form.specifications : "",
      seo_title: opts.seo ? form.seo_title : "",
      seo_description: opts.seo ? form.seo_description : "",
      seo_keywords: opts.seo ? form.seo_keywords : "",
      slug: "",
      variants: opts.variants ? form.variants.map((v) => ({ ...v, id: `${v.id}-copy` })) : [],
      option_groups: opts.variants
        ? form.option_groups.map((g) => ({
            ...g,
            id: `${g.id}-copy`,
            values: g.values.map((v) => ({ ...v, id: `${v.id}-copy` })),
          }))
        : [],
      mainImage: opts.images ? form.mainImage : null,
      galleryImages: opts.images ? form.galleryImages : [],
      contentImages: opts.images ? form.contentImages : [],
      images: opts.images ? form.images : [],
      stock: opts.stock ? form.stock : src.stock,
    };
    setDuplicateOpen(false);
    setSaving(true);
    try {
      const id = await persist(next, "draft", { forceCreate: true });
      router.push(`/admin/products/${id}/edit`);
    } catch (e) {
      setToast(`商品儲存失敗${e instanceof Error ? `：${e.message}` : ""}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1600px] space-y-4">
        <div className="h-16 animate-pulse rounded-xl bg-white" />
        <div className="h-64 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="space-y-3 py-16 text-center">
        <p>找不到此商品</p>
        <Link href="/admin/products">
          <Button variant="outline">返回商品列表</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="-mx-4 min-h-full bg-[#F7F8FA] px-4 py-6 md:-mx-6 md:px-6">
      <div className="mx-auto max-w-[1600px]">
        <ProductFormHeader
          mode={mode}
          isPublished={form.status === "active"}
          dirty={dirty}
          saving={saving}
          autoSaveLabel={autoSaveLabel}
          onSaveDraft={() => void saveManual()}
          onPublish={() => void publish()}
          onPreview={preview}
          onDuplicate={mode === "edit" ? () => setDuplicateOpen(true) : undefined}
        />

        {mode === "create" ? (
          <div className="mb-4 inline-flex rounded-xl border border-gray-200 bg-white p-1 text-sm">
            <button
              type="button"
              className={`rounded-lg px-3 py-1.5 ${layoutMode === "wizard" ? "bg-[#153E73] text-white" : ""}`}
              onClick={() => setLayoutMode("wizard")}
            >
              分步上架
            </button>
            <button
              type="button"
              className={`rounded-lg px-3 py-1.5 ${layoutMode === "quick" ? "bg-[#153E73] text-white" : ""}`}
              onClick={() => setLayoutMode("quick")}
            >
              快速新增
            </button>
            <button
              type="button"
              className={`rounded-lg px-3 py-1.5 ${layoutMode === "full" ? "bg-[#153E73] text-white" : ""}`}
              onClick={() => setLayoutMode("full")}
            >
              完整設定
            </button>
          </div>
        ) : null}

        {toast ? <p className="mb-3 rounded-xl bg-white px-4 py-2 text-sm text-[#153E73] shadow-sm">{toast}</p> : null}
        {errors.form || errors.image ? (
          <p className="mb-3 text-sm text-[#F16458]">{errors.form || errors.image}</p>
        ) : null}

        {mode === "create" && layoutMode === "wizard" ? (
          <div className="space-y-5">
            <nav className="overflow-x-auto rounded-[14px] border border-[#E7EAF0] bg-white p-3">
              <ol className="flex min-w-max items-center gap-2">
                {WIZARD_STEPS.map((step, index) => {
                  const active = index === wizardStep;
                  const done = index < wizardStep;
                  return (
                    <li key={step.id} className="flex items-center gap-2">
                      {index > 0 ? <span className="text-slate-300">→</span> : null}
                      <button
                        type="button"
                        onClick={() => setWizardStep(index)}
                        className={cn(
                          "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                          active && "shadow-sm",
                          !active && !done && "text-slate-500"
                        )}
                        style={
                          active
                            ? { backgroundColor: BRAND, color: NAVY }
                            : done
                              ? { color: NAVY }
                              : undefined
                        }
                      >
                        <span
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full text-xs",
                            active ? "bg-white/70" : "bg-slate-100"
                          )}
                        >
                          {done ? "✓" : index + 1}
                        </span>
                        {step.label}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>

            <div className="rounded-[14px] border border-[#E7EAF0] bg-white p-4 sm:p-5">
              {WIZARD_STEPS[wizardStep]?.id === "basic" ? (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                  <ProductBasicInfo form={form} patch={patch} errors={errors} />
                  <ProductQuickSettings
                    form={form}
                    patch={patch}
                    categories={categories}
                    errors={errors}
                    salesModeSupported={salesModeSupported}
                  />
                </div>
              ) : null}
              {WIZARD_STEPS[wizardStep]?.id === "specs" ? (
                <ProductSpecBuilder form={form} onChange={patch} />
              ) : null}
              {WIZARD_STEPS[wizardStep]?.id === "media" ? (
                <div className="space-y-4">
                  <section>
                    <h2 className="mb-3 text-base font-semibold" style={{ color: NAVY }}>
                      商品圖片
                    </h2>
                    <ProductImageManager
                      productId={productId}
                      main={form.mainImage}
                      gallery={form.galleryImages}
                      content={form.contentImages}
                      onMainChange={(mainImage) =>
                        patch({
                          mainImage,
                          images: mergeMainGalleryToImages(mainImage, form.galleryImages),
                        })
                      }
                      onGalleryChange={(galleryImages) =>
                        patch({
                          galleryImages,
                          images: mergeMainGalleryToImages(form.mainImage, galleryImages),
                        })
                      }
                      onContentChange={(contentImages) => patch({ contentImages })}
                    />
                  </section>
                  <ProductDescription form={form} patch={patch} />
                </div>
              ) : null}
              {WIZARD_STEPS[wizardStep]?.id === "other" ? (
                <ProductAdvancedSettings
                  form={form}
                  patch={patch}
                  stores={stores}
                  brands={brands}
                  suppliers={suppliers}
                  groupBuyCategories={groupBuyCategories}
                  lockGroupBuy={groupBuy}
                  productId={productId}
                  createdAt={meta.created_at}
                  updatedAt={meta.updated_at}
                />
              ) : null}
              {WIZARD_STEPS[wizardStep]?.id === "done" ? (
                <div className="space-y-4 py-6 text-center">
                  <h2 className="text-xl font-semibold" style={{ color: NAVY }}>
                    準備完成
                  </h2>
                  <p className="text-sm text-slate-600">
                    商品「{form.name || "未命名"}」共 {form.variants.length} 個 SKU 組合。
                    可儲存草稿或立即上架。
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="h-10"
                      disabled={saving}
                      onClick={() => void saveManual()}
                    >
                      儲存草稿
                    </Button>
                    <Button
                      type="button"
                      className="h-10"
                      style={{ backgroundColor: BRAND, color: NAVY }}
                      disabled={saving}
                      onClick={() => void publish()}
                    >
                      立即上架
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-10"
                disabled={wizardStep <= 0}
                onClick={() => setWizardStep((s) => Math.max(0, s - 1))}
              >
                上一步
              </Button>
              {wizardStep < WIZARD_STEPS.length - 1 ? (
                <Button
                  type="button"
                  className="h-10"
                  style={{ backgroundColor: BRAND, color: NAVY }}
                  onClick={() => setWizardStep((s) => Math.min(WIZARD_STEPS.length - 1, s + 1))}
                >
                  下一步
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10"
                    disabled={saving}
                    onClick={() => void saveManual()}
                  >
                    儲存草稿
                  </Button>
                  <Button
                    type="button"
                    className="h-10"
                    style={{ backgroundColor: BRAND, color: NAVY }}
                    disabled={saving}
                    onClick={() => void publish()}
                  >
                    立即上架
                  </Button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              <ProductBasicInfo form={form} patch={patch} errors={errors} />
              <section className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
                <h2 className="mb-3 text-base font-semibold text-[#153E73]">② 商品圖片</h2>
                <ProductImageManager
                  productId={productId}
                  main={form.mainImage}
                  gallery={form.galleryImages}
                  content={form.contentImages}
                  onMainChange={(mainImage) =>
                    patch({ mainImage, images: mergeMainGalleryToImages(mainImage, form.galleryImages) })
                  }
                  onGalleryChange={(galleryImages) =>
                    patch({ galleryImages, images: mergeMainGalleryToImages(form.mainImage, galleryImages) })
                  }
                  onContentChange={(contentImages) => patch({ contentImages })}
                />
              </section>
              <ProductDescription form={form} patch={patch} />
              {mode === "edit" || layoutMode === "full" ? (
                <ProductAdvancedSettings
                  form={form}
                  patch={patch}
                  stores={stores}
                  brands={brands}
                  suppliers={suppliers}
                  groupBuyCategories={groupBuyCategories}
                  lockGroupBuy={groupBuy}
                  productId={productId}
                  createdAt={meta.created_at}
                  updatedAt={meta.updated_at}
                />
              ) : null}
            </div>
            <ProductQuickSettings
              form={form}
              patch={patch}
              categories={categories}
              errors={errors}
              salesModeSupported={salesModeSupported}
            />
          </div>
        )}
      </div>
      <DuplicateProductModal open={duplicateOpen} onClose={() => setDuplicateOpen(false)} onConfirm={(opts) => void clone(opts)} />
    </div>
  );
}
