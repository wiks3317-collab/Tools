# 小工具集

19 個日常小工具集合在一個網站，開瀏覽器就能用，不用安裝任何東西。

👉 **線上使用：https://wiks3317-collab.github.io/Tools/**

## 工具清單

| 工具 | 說明 |
| --- | --- |
| 文件／表格比對 | 兩份文件或表格的差異比對 |
| PDF 工具 | PDF 處理與 OCR 辨識 |
| 語音／影片轉文字 | 把語音或影片內容轉成文字 |
| QR Code／條碼 | 產生與掃描 QR Code、條碼 |
| 換算與計算工具箱 | 單位換算與常用計算 |
| 資料格式轉換工具 | JSON、CSV 等格式互轉 |
| 編碼／解碼 | Base64、URL 等編解碼 |
| 圖片處理與編輯 | 圖片壓縮、轉檔與編輯 |
| Emoji／特殊符號圖庫 | 中英文搜尋、Unicode 碼位查詢 |
| 政府標案查詢 | 查詢政府採購標案 |
| Office 字型批次修改 | 批次更換 Office 文件字型 |
| 程式碼美化與排版 | 程式碼格式化 |
| 網路測速 | 測試目前網路速度 |
| 雲端硬碟快傳站 | 檔案會上傳到 Google Apps Script／雲端硬碟暫存分享，72 小時後自動清理（需存取金鑰） |
| 郵遞區號查詢與地址翻譯 | 台灣郵遞區號查詢、中英地址翻譯 |
| 安全密碼產生器 | 加密亂數產生高強度密碼，本機運算 |
| 台灣證件號碼驗證 | 身分證字號、統一編號檢查碼驗證 |
| 文字處理工具 | 字數統計、繁簡／全半形轉換、去重複行、排序 |
| 專案管理與甘特圖 | 多專案、任務與負責人、里程碑與甘特圖時程 |

## 特色

- 每個工具都是獨立頁面，點了就用
- 多數工具純前端運作，檔案與資料不離開你的瀏覽器（例外見下方「隱私與連外」）
- 較重的運算交給 Web Worker 處理，頁面不卡頓
- 多種主題配色可切換
- PWA：可加入主畫面，工具頁面與已載入的 CDN 資源可離線使用
- CDN 版本清單見 `cdn-versions.json`，可用 `node scripts/scan-cdn.mjs` 檢查是否有未登記的新版本

## 隱私與連外

多數工具的檔案處理都在瀏覽器本機執行，不會上傳。以下工具會連外，使用前請留意：

- **雲端硬碟快傳站**：與其他工具不同，這裡的檔案會**上傳**到站長部署的 Google Apps Script／Google 雲端硬碟暫存，保留 72 小時後自動清理；存取與刪除需輸入存取金鑰。請勿放入不該外流的資料。勾選「記在此裝置」時，金鑰會明文儲存在該瀏覽器，公用電腦請取消勾選。
- **政府標案查詢**：查詢條件會送到 g0v 標案 API（`pcc-api.openfun.app`）取得招標、決標資料。
- **網路測速**：會與 Cloudflare 測速伺服器傳輸隨機資料（不會上傳你的檔案），並向 IP 查詢服務取得本機 IP 與地區；這些服務會看到你的 IP 位址。
- **換算與計算工具箱**：即時匯率只向 `open.er-api.com` 下載匯率資料，不會送出你輸入的金額。
- **CDN 與 AI 模型下載**：部分工具首次使用需從 CDN 下載函式庫，或下載 AI 模型（如語音辨識的 Whisper、圖片 AI 去背）到瀏覽器快取；下載後仍在本機運算，檔案不會因此上傳。

## 開發與檢查

- 單元測試：`node --test tests/*.test.mjs`
- 工具清單一致性（index／README／manifest／sw.js 數量與名稱、資產版本、欄位字級）：`node scripts/check-tools.mjs`
- CDN 版本清單：`node scripts/scan-cdn.mjs`
- 郵遞區號資料：`node scripts/check-zip-data.mjs`

## 技術

- HTML / CSS / JavaScript，共用 `common.js` 與 `style.css`，部署於 GitHub Pages

## 雲端硬碟快傳站後端（Apps Script 需配合修改）

前端已改為**所有請求一律 POST、存取金鑰只放在 JSON body，絕不放在 URL query**
（舊版 `list`／`mkdir`／`download`／`delete`／`clear` 用 GET `?token=…`，金鑰會進伺服器／代理紀錄）。
後端 Apps Script 必須同步修改，否則上述操作會失敗（上傳原本就是 POST，不受影響）：

1. `doPost(e)` 解析 body：`const body = JSON.parse(e.postData.contents)`。
   前端 `Content-Type` 是 `text/plain;charset=utf-8`（為了不觸發 CORS preflight，Apps Script 無法處理 OPTIONS），
   所以不能依賴 `e.parameter`，要自己 `JSON.parse`。
2. 依 `body.action` 分派：`list`／`mkdir`／`download`／`delete`／`clear`（參數如 `folderId`、`itemId`、`itemType`、`name` 都在 body），
   無 `action`（或原本上傳欄位 `fileName`／`base64`）維持原上傳邏輯。
3. 金鑰驗證改讀 `body.token`，與後端設定的 `ACCESS_TOKEN` 比對；**移除／停用 `doGet` 的 token 驗證與操作分派**
   （`doGet` 可直接回錯誤），避免金鑰再經 URL 傳送。
4. 回應格式維持原 JSON（`{ ok: true, ... }`／`{ ok: false, error }`），前端不需再改。
5. 修改後重新部署 Web App（新版本），確認部署網址不變或同步更新 `drive_tool.html` 的 `API_URL`。
6. 若舊金鑰曾出現在 `?token=` 連結中，建議一併更換 `ACCESS_TOKEN`；分享連結改用 `#token=…`（fragment 不會送到伺服器）或手動輸入，舊 `?token=` 連結前端已不採用。

## 安全加固（2026-12-22）

- 每頁 CSP：`default-src 'none'` 起頭，逐頁放行所需的 `script-src`／`style-src`／`connect-src`／`worker-src` 等來源；
  `img-src` 全站只允許 `'self' data: blob:`，防止以圖片請求外送資料。因各頁有 inline script／style，`script-src`／`style-src` 仍需 `'unsafe-inline'`；
  wasm 工具另加 `'wasm-unsafe-eval'`。網路測速的 `connect-src` 維持 `https:`（需探測任意自訂網站），但 `script-src` 已收緊為只允許 Cloudflare 測速站。
  PDF 工具補上 Tesseract.js 預設的 jsDelivr 來源、圖片 AI 去背補上模型來源 `staticimgly.com`（先前 `connect-src` 未放行，這兩個功能原本會被擋）。
- Service Worker 不攔截、不快取網址帶 `token`／`key` 等敏感參數的請求；版本 bump 會清掉舊快取。
- CDN 版本全釘死完整版本（ruff `0.14.9`、clang-format `22.1.8`、國旗字型 `0.1.10`），同套件雙版本統一
  （web-tree-sitter 統一 `0.20.8`，與 tree-sitter-wasms `0.1.11` 語法檔相容）；`tests/security.test.mjs` 會擋下浮動版本與 CSP 退化。
