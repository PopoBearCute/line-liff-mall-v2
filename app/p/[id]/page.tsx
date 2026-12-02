import type { Metadata } from "next";
import Link from "next/link";
import { getCanonicalSiteOrigin, getDmItemById } from "@/lib/dm-server";
import {
  formatCommaPrice,
  formatShortDate,
  splitBrandAndTitle,
} from "@/lib/dm-types";
import { RedirectClient } from "./redirect-client";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preview?: string }>;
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
  const unit = item.unit ? `/${item.unit}` : "";
  const ogTitle = `團購價 $${formatCommaPrice(price)}${unit}｜${title}`;
  const ogDescription =
    saved > 0
      ? `原價 $${formatCommaPrice(orig)}（現省 $${formatCommaPrice(
          saved
        )}）· 活動至 ${formatShortDate(item.campaign_end)} 止 · 點擊直接前往中油行動商城下單`
      : `活動至 ${formatShortDate(
          item.campaign_end
        )} 止 · 點擊直接前往中油行動商城下單`;

  const version = encodeURIComponent(item.synced_at || "1");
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

export default async function ProductSharePage({
  params,
  searchParams,
}: PageProps) {
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const item = await getDmItemById(Number(id));
  const isPreview = resolvedSearch?.preview === "1";

  if (!item) {
    return (
      <main className="min-h-screen bg-[#f2f2f3] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border-[1.5px] border-[#c7c7c7] border-t-4 border-t-[#b81d33] p-6 text-center shadow-sm">
          <h1 className="text-lg font-black text-[#111]">
            找不到此團購商品
          </h1>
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

  const cardImagePath = `/api/card-image/${item.omo_id}?v=${encodeURIComponent(
    item.synced_at || "1"
  )}`;

  return (
    <main className="min-h-screen bg-[#f2f2f3] flex items-center justify-center p-4">
      <RedirectClient targetUrl={item.share_url} disableRedirect={isPreview} />

      <div className="w-full max-w-lg bg-white border-[1.5px] border-[#c7c7c7] border-t-4 border-t-[#b81d33] p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="text-xs font-black text-[#b81d33]">
            中油 PAY 行動商城團購導購
          </span>
          {isPreview && (
            <span className="text-[11px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5">
              預覽模式（已暫停自動跳轉）
            </span>
          )}
        </div>

        <img
          src={cardImagePath}
          alt={item.name}
          className="w-full border border-slate-200 bg-white mb-4"
        />

        <p className="text-sm font-bold text-slate-700 text-center mb-3">
          {isPreview
            ? "客人點開商品卡後，系統會自動跳轉至下方按鈕的中油下單頁。"
            : "正在前往中油行動商城下單頁..."}
        </p>

        <a
          href={item.share_url}
          className="block w-full py-3 bg-[#d61f2c] hover:bg-[#b81d33] text-white text-center text-sm font-black transition-colors"
        >
          立即前往中油商城下單
        </a>

        <Link
          href="/"
          className="mt-2.5 block w-full py-2 border border-[#c7c7c7] bg-white hover:bg-slate-100 text-slate-600 text-center text-xs font-bold"
        >
          瀏覽全部當期團購商品
        </Link>
      </div>
    </main>
  );
}
