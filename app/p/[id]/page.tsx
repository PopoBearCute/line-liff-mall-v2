import type { Metadata } from "next";
import Link from "next/link";
import { getCanonicalSiteOrigin, getDmItemById } from "@/lib/dm-server";
import {
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "@/lib/dm-types";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await getDmItemById(Number(id));
  const origin = getCanonicalSiteOrigin();

  if (!item) {
    return {
      title: "找不到團購商品｜中油行動商城",
      description: "此團購商品連結不存在或已下架，請回團購首頁選購。",
    };
  }

  const { title } = splitBrandAndTitle(item.name);
  const price = Number(item.group_buy_price ?? 0);
  const orig = Number(item.origin_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;
  const unitLabel = item.unit || "件";

  const ogTitle = title;
  const ogDescription =
    saved > 0
      ? `原價 $${formatCommaPrice(orig)} 省 $${formatCommaPrice(saved)} · ${
          item.min_qty || 1
        }${unitLabel}成團 · 活動至 ${formatShortDate(item.campaign_end)} 止`
      : `${item.min_qty || 1}${unitLabel}成團 · 活動至 ${formatShortDate(
          item.campaign_end
        )} 止`;

  const version = `2-${encodeURIComponent(item.synced_at || "1")}`;
  const cardImageUrl = `${origin}/api/card-image/${item.omo_id}?v=${version}`;
  const pageUrl = `${origin}/p/${item.omo_id}`;

  return {
    title: ogTitle,
    description: ogDescription,
    openGraph: {
      type: "website",
      url: pageUrl,
      title: ogTitle,
      description: ogDescription,
      siteName: "中油行動商城團購",
      images: [
        {
          url: cardImageUrl,
          width: 1200,
          height: 630,
          alt: item.name,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
      images: [cardImageUrl],
    },
  };
}

export default async function ProductSharePage({ params }: PageProps) {
  const { id } = await params;
  const item = await getDmItemById(Number(id));

  if (!item) {
    return (
      <main className="min-h-screen bg-[#f2f2f3] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border-[1.5px] border-[#c7c7c7] border-t-4 border-t-[#b81d33] p-6 text-center shadow-sm">
          <h1 className="text-lg font-black text-[#111]">找不到此團購商品</h1>
          <p className="text-sm text-slate-600 mt-2">
            商品連結可能已失效或尚未上架，請返回團購首頁查看最新商品。
          </p>
          <Link
            href="/"
            className="mt-5 inline-block w-full py-2.5 bg-[#005eb8] hover:bg-[#004c96] text-white text-sm font-bold"
          >
            回到中油行動商城團購首頁
          </Link>
        </div>
      </main>
    );
  }

  const hasExplicitBrand = /^[^\w\u4e00-\u9fa5【\[]*【([^】]+)】\s*(.+)$/.test(
    item.name.trim()
  );
  const { brand, title } = splitBrandAndTitle(item.name);
  const orig = Number(item.origin_price ?? 0);
  const price = Number(item.group_buy_price ?? 0);
  const saved = orig > price ? Math.round(orig - price) : 0;
  const unitLabel = item.unit || "件";

  return (
    <main className="min-h-screen bg-[#f2f2f3] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border-[1.5px] border-[#c7c7c7] border-t-4 border-t-[#b81d33] p-5 shadow-sm">
        {hasExplicitBrand && (
          <div className="text-xs font-semibold text-[#555]">{brand}</div>
        )}
        <h1 className="text-lg font-black text-[#111] leading-snug mt-0.5">
          {title}
        </h1>
        {item.multi_spec && (
          <p className="text-xs text-[#555] mt-1">規格：{item.multi_spec}</p>
        )}

        <div className="mt-4 flex items-end justify-between gap-4 border-y border-slate-200 py-4">
          <div className="flex-1 flex flex-col items-start gap-2.5">
            <img
              src={item.image_url}
              alt={item.name}
              className="w-36 h-36 object-contain bg-white self-center"
            />
            <div className="border border-[#5b84b1] bg-white text-[#3a6491] px-2.5 py-1 text-[11px] font-bold leading-tight text-center">
              <div>活動至 {formatShortDate(item.campaign_end)} 止</div>
              <div>
                — {item.min_qty || 1}
                {unitLabel}成團 —
              </div>
            </div>
          </div>

          <div className="shrink-0 text-right tabular-nums leading-none">
            {saved > 0 && (
              <>
                <div className="text-xl font-bold text-[#111]">
                  {formatCommaPrice(orig)}
                </div>
                <div className="text-xl font-extrabold text-[#d61f2c] mt-0.5">
                  -{formatCommaPrice(saved)}
                </div>
                <div className="border-t-2 border-[#222] my-1.5" />
              </>
            )}
            <div className="flex items-baseline justify-end text-[#111] font-black">
              <span className="text-lg font-extrabold mr-0.5 self-start mt-0.5">
                $
              </span>
              <span className="text-4xl leading-none">
                {formatCommaPrice(price)}
              </span>
              {item.unit && (
                <span className="text-xs font-bold text-[#333] ml-0.5">
                  /{item.unit}
                </span>
              )}
            </div>
          </div>
        </div>

        <a
          href={item.share_url}
          className="mt-4 block w-full py-3.5 bg-[#d61f2c] hover:bg-[#b81d33] text-white text-center text-base font-black transition-colors"
        >
          立即開啟中油 Pay 下單
        </a>

        <p className="mt-2.5 text-[11px] text-slate-500 text-center leading-relaxed">
          若點擊後未自動開啟中油 Pay，請點右上角「…」改用手機預設瀏覽器開啟
        </p>

        <Link
          href="/"
          className="mt-3 block w-full py-2 border border-[#c7c7c7] bg-white hover:bg-slate-100 text-slate-600 text-center text-xs font-bold"
        >
          瀏覽全部當期團購商品
        </Link>
      </div>
    </main>
  );
}
