"use client";

import "./dm-print.css";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Copy, Printer, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  DmItem,
  calcDiscountPct,
  formatPrice,
  formatShortDate,
} from "@/lib/dm-types";

const STATION_STORAGE_KEY = "dm_station_name";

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
  const [perPage, setPerPage] = useState<4 | 8>(8);
  const [densityInitialized, setDensityInitialized] = useState(false);
  const [stationName, setStationName] = useState("");

  useEffect(() => {
    const savedStation = localStorage.getItem(STATION_STORAGE_KEY);
    if (savedStation) setStationName(savedStation);
  }, []);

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
            setPerPage(loaded.length <= 4 ? 4 : 8);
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
    return `${formatShortDate(starts[0])} ～ ${formatShortDate(ends[ends.length - 1])}`;
  }, [items]);

  const pages = useMemo(() => chunkItems(items, perPage), [items, perPage]);

  if (isLoading) {
    return (
      <div className="dm-state">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-2" />
        <p>正在產生 A4 團購型錄...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dm-state">
        <p className="font-bold text-red-600 text-lg">⚠️ 載入失敗</p>
        <p className="text-sm text-slate-500 mt-1">{error}</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-4 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold cursor-pointer"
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
          className="mt-4 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-bold cursor-pointer"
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
            </span>
          </div>

          <div className="dm-toolbar-controls">
            {/* Density Switch */}
            <div className="dm-density-group" role="group" aria-label="每頁密度">
              <button
                type="button"
                onClick={() => setPerPage(4)}
                className={`dm-density-btn ${perPage === 4 ? "is-active" : ""}`}
              >
                每頁 4 品（大圖）
              </button>
              <button
                type="button"
                onClick={() => setPerPage(8)}
                className={`dm-density-btn ${perPage === 8 ? "is-active" : ""}`}
              >
                每頁 8 品（精簡）
              </button>
            </div>

            {/* Station Name */}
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

      {/* A4 Portrait Pages */}
      <div className="dm-pages">
        {pages.map((pageItems, pageIdx) => (
          <section
            key={pageIdx}
            className={`dm-sheet ${perPage === 4 ? "dm-sheet-4" : "dm-sheet-8"}`}
          >
            {/* Header Banner */}
            {pageIdx === 0 ? (
              <header className="dm-banner">
                <div className="dm-banner-brand">
                  <img
                    src="/mall-icon.png"
                    alt="中油行動商城"
                    className="dm-banner-logo"
                  />
                  <div>
                    <h1 className="dm-banner-title">中油行動商城 團購優惠特報</h1>
                    <p className="dm-banner-sub">
                      {stationName.trim()
                        ? `${stationName.trim()} 嚴選推薦 · `
                        : ""}
                      活動期間：{dateSummary}
                    </p>
                  </div>
                </div>
                <div className="dm-banner-tip">掃描各商品 QR Code 立即下單</div>
              </header>
            ) : (
              <header className="dm-sub-banner">
                <span>
                  中油行動商城 團購優惠特報
                  {stationName.trim() ? `｜${stationName.trim()}` : ""}
                </span>
                <span>活動期間：{dateSummary}</span>
              </header>
            )}

            {/* Product Grid */}
            <div className={`dm-grid ${perPage === 4 ? "dm-grid-4" : "dm-grid-8"}`}>
              {pageItems.map((item) => {
                const discountPct = calcDiscountPct(
                  item.origin_price,
                  item.group_buy_price
                );
                const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                  item.share_url
                )}`;
                const hasOrig =
                  item.origin_price !== null &&
                  Number(item.origin_price) > Number(item.group_buy_price);

                return (
                  <article key={item.omo_id} className="dm-card">
                    {discountPct > 0 && (
                      <div className="dm-badge">省 {discountPct}%</div>
                    )}

                    <div className="dm-card-img-wrap">
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="dm-card-img"
                      />
                    </div>

                    <div className="dm-card-content">
                      <h2 className="dm-card-name">{item.name}</h2>
                      {item.multi_spec && (
                        <p className="dm-card-spec">口味/規格：{item.multi_spec}</p>
                      )}

                      <div className="dm-card-bottom">
                        <div className="dm-card-price-block">
                          <div className="dm-card-prices">
                            <span className="dm-card-price">
                              <span className="dm-dollar">$</span>
                              {formatPrice(item.group_buy_price)}
                            </span>
                            {item.unit && (
                              <span className="dm-card-unit">/{item.unit}</span>
                            )}
                            {hasOrig && (
                              <span className="dm-card-orig">
                                原價 ${formatPrice(item.origin_price)}
                              </span>
                            )}
                          </div>
                          <div className="dm-card-meta">
                            <span>活動至 {formatShortDate(item.campaign_end)} 止</span>
                            {item.min_qty ? (
                              <span>
                                · {item.min_qty}
                                {item.unit || "件"}成團
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="dm-card-qr-box">
                          <img
                            src={qrUrl}
                            alt={`${item.name} 下單 QR Code`}
                            className="dm-card-qr"
                          />
                          <span className="dm-card-qr-label">掃碼下單</span>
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
          <Loader2 className="w-8 h-8 animate-spin text-blue-600 mb-2" />
          <p>正在準備列印頁面...</p>
        </div>
      }
    >
      <DmPrintContent />
    </Suspense>
  );
}
