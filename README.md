# 港式台牌計番器

由用家原有 `hk-mahjong-calculator` 專案還原嘅手機優先港式台牌計番器。

## 功能

- 手牌、食糊張、碰、上、明槓同暗槓輸入
- 自動牌型拆解、判番及不重複計算
- 手動補加、矛盾提示、番表速查
- 自訂固定番數及明暗番數
- 現金獎底數計算
- 柔和綠、黑橙、深海藍、暖米白及霧紫五款主題
- 可安裝到手機或桌面

自訂番數及主題選擇只儲存喺目前瀏覽器，唔會跨裝置同步；轉用新網域或清除瀏覽器資料後，需要重新設定。

## 開發

```bash
npm install
npm run dev
```

## 檢查

```bash
npm run check
npm test
npm run build
```

計番引擎、番表、牌面圖像及規則測試沿用用家原有 repo；介面補上手機安全區、鍵盤操作及 PWA 支援。

## 獨立部署

呢個係純靜態網站，唔需要伺服器、資料庫或 Kimi 先可以運作。可以將呢個 GitHub repo 連接到 Cloudflare Pages、Netlify 或 Vercel，設定如下：

- Framework preset：**Vite**
- Build command：`npm run build`
- Build output directory：`dist`
- Root directory：留空或 `/`

部署平台會提供一個獨立網址；之後每次推送更新到 `main`，平台都會自動重新建立網站。首次部署完成後，應開啟新網址測試入牌、判番、重新整理及手機顯示。
