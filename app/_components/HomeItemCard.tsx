"use client";

import { Check, ImageDown, Share2 } from "lucide-react";
import {
  DmItem,
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "@/lib/dm-types";
import { buildProductCardImageUrl } from "@/lib/line-share";

interface HomeItemCardProps {
  item: DmItem;
  isSelected: boolean;
  onToggle: (id: number) => void;
  onShare: (item: DmItem) => void;
}

/**
 * Costco MVM-inspired homepage card: sharp rectangle, brand eyebrow + bold title,
 * clean product image, blue deadline stamp, vertical subtraction price math,
 * and compact zero-login LINE share / direct PNG download buttons.
 */
export function HomeItemCard({
  item,
  isSelected,
  onToggle,
  onShare,
}: HomeItemCardProps) {
  const orig = Number(item.origin_price ?? 0);
  const price = Number(item.group_buy_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;
  const { brand, title } = splitBrandAndTitle(item.name);

  return (
    <div
      id={`dm-item-${item.omo_id}`}
      onClick={() => onToggle(item.omo_id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          onToggle(item.omo_id);
        }
      }}
      className={`group flex flex-col rounded-none bg-white border-[1.5px] transition-colors cursor-pointer select-none overflow-hidden ${
        isSelected
          ? "border-[#005eb8] bg-[#f4f8fd] ring-1 ring-[#005eb8]"
          : "border-[#c7c7c7] hover:border-[#888]"
      }`}
    >
      {/* Top Typographic Block */}
      <div className="p-3 pb-0 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold text-[#555] truncate">
            {brand}
          </div>
          <h3 className="text-[15px] font-black text-[#111] leading-snug line-clamp-2 mt-0.5">
            {title}
          </h3>
          {item.multi_spec && (
            <p className="text-[11px] text-[#555] truncate mt-0.5">
              規格：{item.multi_spec}
            </p>
          )}
        </div>
        <span
          className={`w-5 h-5 shrink-0 rounded-none border-[1.5px] flex items-center justify-center mt-0.5 ${
            isSelected
              ? "bg-[#005eb8] border-[#005eb8] text-white"
              : "border-[#999] bg-white text-transparent"
          }`}
        >
          <Check className="w-3.5 h-3.5 stroke-[3]" />
        </span>
      </div>

      {/* Bottom Split: Left Image + Blue Stamp | Right Vertical Price Math + Compact LINE Button */}
      <div className="flex items-end justify-between gap-3 p-3 pt-2 mt-auto">
        <div className="flex-1 min-w-0 flex flex-col items-start gap-2">
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            className="w-28 h-28 object-contain bg-white self-center"
          />
          <div className="border border-[#5b84b1] bg-white text-[#3a6491] px-2 py-0.5 text-[10px] font-bold leading-tight text-center">
            <div>活動至 {formatShortDate(item.campaign_end)} 止</div>
            <div>
              — {item.min_qty || 1}
              {item.unit || "件"}成團 —
            </div>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-end justify-between self-stretch gap-2">
          <div className="text-right tabular-nums leading-[0.98] mt-1">
            {saved > 0 && (
              <>
                <div className="text-[18px] font-bold text-[#111]">
                  {formatCommaPrice(orig)}
                </div>
                <div className="text-[18px] font-extrabold text-[#d61f2c] mt-0.5">
                  -{formatCommaPrice(saved)}
                </div>
                <div className="border-t-[1.5px] border-[#222] my-1" />
              </>
            )}
            <div className="flex items-baseline justify-end text-[#111] font-black">
              <span className="text-[15px] font-extrabold mr-0.5 self-start mt-0.5">
                $
              </span>
              <span className="text-[26px] leading-none">
                {formatCommaPrice(price)}
              </span>
              {item.unit && (
                <span className="text-[11px] font-bold text-[#333] ml-0.5">
                  /{item.unit}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <a
              href={buildProductCardImageUrl(item)}
              download={`cpcmall-${item.omo_id}.png`}
              onClick={(e) => e.stopPropagation()}
              aria-label="下載商品圖卡"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-none border border-[#c7c7c7] bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5" />
              存圖
            </a>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onShare(item);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-none border border-[#06C755] bg-white hover:bg-[#06C755] text-[#059c42] hover:text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              分享至 LINE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
