# 中油行動商城｜當期團購 DM 產生器（cpcmall.shop）

專供台灣中油加油站現場推廣與團購群組分享使用的極簡公開工具（無須登入），資料由公司內網排程定期自 OMO 後台同步至 Supabase `public.groupbuy_dm_items`。

## 主要路由與功能

| 路由 | 說明 |
|---|---|
| `/` | 當期團購商品清單（依活動起日降冪排列、關鍵字搜尋、勾選品項與單品分享） |
| `/dm` | Costco 會員皮夾（MVM）風格 A4 直式可列印／另存 PDF 傳單（4／6／8 品切換、站名抬頭、官方下單 QR Code） |
| `/p/[id]` | 單品分享落地頁，提供動態 OG 預覽與「前往中油 PAY 行動商城下單」引導 |
| `/api/dm-items` | 讀取 Supabase `groupbuy_dm_items` 當期有效商品 |
| `/api/card-image/[id]` | 動態產生 1200×630 Costco 風格價格圖卡（供 LINE 連結預覽使用） |
| `/intro`（含 `/intro/station`、`/intro/sales`） | 團購系統操作導引（讀取 `public/intro-content/`） |
| `/invoice` | 手機版統一發票／載具設定互動引導（讀取 `public/invoice-guide/`） |

## 開發與部署

- **本機開發**：`npm run dev`
- **正式建置**：`npm run build`
- **環境變數**（參考 `.env.example`）：`NEXT_PUBLIC_SUPABASE_URL`、`NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **雲端部署**：推送至 `main` 分支即觸發 `cloudbuild.yaml` 建置容器（`Dockerfile`）並部署至 Cloud Run（`asia-east1`）。
