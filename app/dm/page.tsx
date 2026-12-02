"use client";

import "./dm-print.css";

import { CSSProperties, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Copy, Printer, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  DmItem,
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "@/lib/dm-types";

const STATION_STORAGE_KEY = "dm_station_name";
const A4_WIDTH_PX = (210 * 96) / 25.4;

type Density = 4 | 6 | 8;

function chunkItems<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

function DmPrintContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const idsParam = searchParams.get("ids") || "";

  const [items, setItems] = useState<DmItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [perPage, setPerPage] = useState<Density>(6);
  const [densityInitialized, setDensityInitialized] = useState(false);
  const [stationName, setStationName] = useState("");
  const [previewScale, setPreviewScale] = useState(1);
  const pagesRef = useRef<HTMLDivElement | null>(null);
  const firstSheetRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const savedStation = localStorage.getItem(STATION_STORAGE_KEY);
    if (savedStation) setStationName(savedStation);
  }, []);

  useEffect(() => {
    const updateScale = () => {
      const pagesEl = pagesRef.current;
      const sheetWidth = firstSheetRef.current?.offsetWidth || A4_WIDTH_PX;
      let availableWidth: number;
      if (pagesEl) {
        const styles = window.getComputedStyle(pagesEl);
        const padX =
          parseFloat(styles.paddingLeft || "0") +
          parseFloat(styles.paddingRight || "0");
        availableWidth = pagesEl.clientWidth - padX;
      } else {
        availableWidth = window.innerWidth - 24;
      }
      if (availableWidth <= 0 || sheetWidth <= 0) return;
      const nextScale = Math.min(1, Math.max(0.2, availableWidth / sheetWidth));
      setPreviewScale(nextScale);
    };

    updateScale();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined" && pagesRef.current) {
      observer = new ResizeObserver(updateScale);
      observer.observe(pagesRef.current);
    }

    window.addEventListener("resize", updateScale);
    window.addEventListener("orientationchange", updateScale);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateScale);
      window.removeEventListener("orientationchange", updateScale);
    };
  }, [isLoading, items.length]);

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      setError("");
      try {
        const qs = idsParam
          ? `?ids=${encodeURIComponent(idsParam)}&t=${Date.now()}`
          : `?t=${Date.now()}`;
        const res = await fetch(`/api/dm-items${qs}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok || !data.success) {
          setError(data.error || "資料載入失敗");
        } else {
          const loaded: DmItem[] = data.items || [];
          setItems(loaded);
          if (!densityInitialized) {
            if (loaded.length <= 4) setPerPage(4);
            else if (loaded.length <= 6) setPerPage(6);
            else setPerPage(8);
            setDensityInitialized(true);
          }
        }
      } catch {
        if (active) setError("無法連線至伺服器");
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [idsParam, densityInitialized]);

  const handleStationChange = (val: string) => {
    setStationName(val);
    localStorage.setItem(STATION_STORAGE_KEY, val);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("已複製列印網址！");
    } catch {
      toast.error("複製失敗，請手動複製瀏覽器網址");
    }
  };

  const dateSummary = useMemo(() => {
    if (items.length === 0) return "";
    const starts = items.map((i) => i.campaign_start).sort();
    const ends = items.map((i) => i.campaign_end).sort();
    return `${starts[0].replace(/-/g, "/")}～${ends[ends.length - 1].replace(/-/g, "/")}`;
  }, [items]);

  const pages = useMemo(() => chunkItems(items, perPage), [items, perPage]);

  if (isLoading) {
    return (
      <div className="dm-state">
        <Loader2 className="w-8 h-8 animate-spin text-[#005eb8] mb-2" />
        <p>正在產生 A4 團購型錄...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dm-state">
        <p className="font-bold text-[#b81d33] text-lg">⚠️ 載入失敗</p>
        <p className="text-sm text-slate-500 mt-1">{error}</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 px-4 py-2 bg-[#005eb8] text-white text-sm font-bold cursor-pointer"
        >
          返回選品頁
        </button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="dm-state">
        <p className="font-bold text-slate-700 text-lg">沒有可列印的團購商品</p>
        <p className="text-sm text-slate-500 mt-1">
          請先回首頁勾選要製作紙本 DM 的當期商品
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 px-4 py-2 bg-[#005eb8] text-white text-sm font-bold cursor-pointer"
        >
          返回選品頁
        </button>
      </div>
    );
  }

  return (
    <div className="dm-wrapper">
      {/* Screen-only Control Bar */}
      <div className="no-print dm-toolbar">
        <div className="dm-toolbar-inner">
          <div className="dm-toolbar-left">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="dm-btn dm-btn-ghost"
            >
              <ArrowLeft className="w-4 h-4" />
              返回選品
            </button>
            <span className="dm-toolbar-meta">
              已選 {items.length} 件 · 共 {pages.length} 頁 A4
              {previewScale < 0.99 ? ` · ${Math.round(previewScale * 100)}% 預覽` : ""}
            </span>
          </div>

          <div className="dm-toolbar-controls">
            <div className="dm-density-group" role="group" aria-label="每頁密度">
              <button
                type="button"
                onClick={() => setPerPage(4)}
                className={`dm-density-btn ${perPage === 4 ? "is-active" : ""}`}
              >
                每頁 4 品（大格）
              </button>
              <button
                type="button"
                onClick={() => setPerPage(6)}
                className={`dm-density-btn ${perPage === 6 ? "is-active" : ""}`}
              >
                每頁 6 品（標準）
              </button>
              <button
                type="button"
                onClick={() => setPerPage(8)}
                className={`dm-density-btn ${perPage === 8 ? "is-active" : ""}`}
              >
                每頁 8 品（精簡）
              </button>
            </div>

            <input
              type="text"
              value={stationName}
              onChange={(e) => handleStationChange(e.target.value)}
              placeholder="選填站名（如：信義站）"
              className="dm-station-input"
            />

            <button
              type="button"
              onClick={handleCopyUrl}
              className="dm-btn dm-btn-secondary"
            >
              <Copy className="w-4 h-4" />
              複製列印連結
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="dm-btn dm-btn-primary"
            >
              <Printer className="w-4 h-4" />
              列印 / 另存 PDF
            </button>
          </div>
        </div>
      </div>

      {/* A4 Portrait Pages (Costco MVM Style) */}
      <div
        ref={pagesRef}
        className="dm-pages"
        style={{ "--dm-scale": String(previewScale) } as CSSProperties}
      >
        {pages.map((pageItems, pageIdx) => (
          <div key={pageIdx} className="dm-sheet-frame">
            <section
              ref={pageIdx === 0 ? firstSheetRef : undefined}
              className={`dm-sheet dm-sheet-${perPage}`}
            >
            {/* Header */}
            {pageIdx === 0 ? (
              <header className="dm-mvm-header">
                <div className="dm-crimson-bar">
                  <div className="dm-crimson-left">
                    <img
                      src="/mall-icon.png"
                      alt="中油行動商城"
                      className="dm-crimson-logo"
                    />
                    <span className="dm-crimson-title">
                      中油 PAY 行動商城｜團購會員優惠特報
                    </span>
                  </div>
                  {stationName.trim() && (
                    <span className="dm-station-tag">
                      {stationName.trim()} 嚴選推薦
                    </span>
                  )}
                </div>
                {dateSummary && (
                  <p className="dm-mvm-notice">活動期間：{dateSummary}</p>
                )}
              </header>
            ) : (
              <header className="dm-mvm-subheader">
                <span>
                  中油 PAY 行動商城｜團購會員優惠特報
                  {stationName.trim() ? `（${stationName.trim()}）` : ""}
                </span>
                <span>活動期間：{dateSummary}</span>
              </header>
            )}

            {/* 2-Column Sharp Rectangular Grid */}
            <div className={`dm-grid dm-grid-${perPage}`}>
              {pageItems.map((item) => {
                const { brand, title } = splitBrandAndTitle(item.name);
                const orig = Number(item.origin_price ?? 0);
                const price = Number(item.group_buy_price ?? 0);
                const saved = orig > price ? Math.round(orig - price) : 0;
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                  item.share_url
                )}`;

                return (
                  <article key={item.omo_id} className="dm-card">
                    {/* Top Left-Aligned Typographic Block */}
                    <div className="dm-card-top">
                      <div className="dm-card-brand">{brand}</div>
                      <h2 className="dm-card-title">{title}</h2>
                      {item.multi_spec && (
                        <p className="dm-card-spec">規格：{item.multi_spec}</p>
                      )}
                    </div>

                    {/* Bottom Split: Left Image + Stamp | Right Price Math + QR */}
                    <div className="dm-card-bottom">
                      <div className="dm-card-left">
                        <div className="dm-card-img-wrap">
                          <img
                            src={item.image_url}
                            alt={item.name}
                            className="dm-card-img"
                          />
                        </div>
                        <div className="dm-stamp-box">
                          <div>活動至 {formatShortDate(item.campaign_end)} 止</div>
                          <div>
                            — {item.min_qty || 1}
                            {item.unit || "件"}成團 —
                          </div>
                        </div>
                      </div>

                      <div className="dm-card-right">
                        <div className="dm-price-math">
                          {saved > 0 ? (
                            <>
                              <div className="dm-price-orig">
                                {formatCommaPrice(orig)}
                              </div>
                              <div className="dm-price-minus">
                                -{formatCommaPrice(saved)}
                              </div>
                              <div className="dm-price-rule" />
                            </>
                          ) : null}
                          <div className="dm-price-final">
                            <span className="dm-dollar">$</span>
                            <span className="dm-price-num">
                              {formatCommaPrice(price)}
                            </span>
                            {item.unit && (
                              <span className="dm-price-unit">/{item.unit}</span>
                            )}
                          </div>
                        </div>

                        <div className="dm-qr-wrap">
                          <img
                            src={qrUrl}
                            alt={`${item.name} 下單 QR Code`}
                            className="dm-qr-img"
                          />
                          <span className="dm-qr-label">掃碼下單</span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Footer */}
            <footer className="dm-footer">
              <span>*實際價格、庫存與取貨站點以中油 PAY 行動商城為準</span>
              <span>
                第 {pageIdx + 1} / {pages.length} 頁
              </span>
            </footer>
            </section>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function DMPage() {
  return (
    <Suspense
      fallback={
        <div className="dm-state">
          <Loader2 className="w-8 h-8 animate-spin text-[#005eb8] mb-2" />
          <p>正在準備列印頁面...</p>
        </div>
      }
    >
      <DmPrintContent />
    </Suspense>
  );
}
