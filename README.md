# LINE 共編排程

以 Vue 3、Vite、LINE LIFF 與 Firebase 打造的 LINE 群組共編排程應用。在 LINE 內建立群組、發起活動，成員在月曆上勾選有空的日子，主揪可一鍵定案日期（可選時間），減少來回喬時間的訊息。

---

## 專案簡介

**LINE 共編排程** 針對「約時間」情境設計：主揪在 LINE 建立群組、預先建立虛擬成員名額，再發起活動並設定可選月份；成員透過邀請連結加入並認領身分後，在月曆上點選有空的日期。系統會統計最多人有空的 Top 3 日期，主揪可決定日期定案（可指定時間或僅定日期）；定案後成員無法再修改空檔，避免反覆更改。

- **群組**：可設定名稱、封面圖與成員（含虛擬成員，供之後認領）。
- **活動**：每個群組可有多個活動，每個活動有標題與可選月份範圍（最多 3 個月），成員在月曆上勾選空檔。
- **主揪**：可代填虛擬成員空檔、決定活動日期與時間；定案前會提醒尚有成員未填寫。不需將機器人加入 LINE 群組。提醒與定案通知透過 LIFF **分享目標選擇器**（`shareTargetPicker`）由主揪選擇聊天室發出（不支援時改為**複製文字**到剪貼簿），同時由後端以 LINE Push 私訊成員。機器人 Webhook 僅負責加好友／收到訊息時回覆「打開排程」引導進 LIFF。
- **邀請**：產生專屬加入連結，可複製或一鍵分享 LINE 邀請卡片。
- **月曆**：以月為單位切換、顯示臺灣假日，點選日期可查看該日誰有空。
- **使用教學**：群組列表可開啟圖文步驟說明（輪播）；網址 `#/help` 會導向列表並帶出教學。

使用方式：在 LINE 聊天室對機器人傳送訊息或加好友時，機器人會回傳「打開排程」按鈕，點擊後開啟 LIFF 頁面。建立群組與發起活動均在 LIFF 網頁內完成，機器人不需加入任何 LINE 群組。未登入 LINE 時仍可瀏覽部分內容；建立／編輯群組與活動等操作需 LINE 登入。

適用於社團、讀書會、球聚、出遊等需要多人一起喬時間的場合。

---

## 功能一覽

| 類別       | 功能                                                                                                             |
| ---------- | ---------------------------------------------------------------------------------------------------------------- |
| 登入       | LINE LIFF 登入（換發 Firebase 身分）、開發模式模擬帳號                                                                                 |
| 群組       | 建立、列表、詳情、編輯（名稱／封面／成員）、刪除、邀請連結、LINE 分享卡片                                        |
| 成員       | 虛擬成員預先建立、邀請連結加入並認領身分、權限（admin／editor／viewer）、移除成員                                |
| 活動       | 發起活動（標題與月份範圍）、活動詳情、編輯（標題／月份／清除資料）、刪除活動                                     |
| 排程       | 月曆選日期填寫空檔、主揪代填、查看每日可參加名單、Top 3 推薦日期、定案（可選 24 小時制時間或僅日期）、定案後鎖定 |
| 提醒／分享 | 主揪透過 LIFF 分享至聊天室（提醒文字或定案 Flex）、不支援時改複製文字；後端同步 Push 私訊成員                                            |
| 其他       | 台灣假日標示、封面圖上傳（Firebase Storage）、群組動作紀錄                                                       |

---

## 技術棧

- **前端**：Vue 3、Vue Router（Hash 模式）、Vite 7、Tailwind CSS 4、LINE LIFF、@pieda/core（通知）、Swiper（教學輪播）、date-fns
- **後端與資料**：Firebase（Firestore、Storage、Functions、Auth）、LINE Messaging API（Webhook 回覆、Push 通知）

---

## 環境需求

- **前端**：Node.js 20.19 以上或 22.12 以上（Vite 7 的要求）
- **Cloud Functions**：Node.js 24（見 `functions/package.json` 的 `engines`）
- npm 或相容套件管理工具

---

## 安裝與本地開發

```bash
# 安裝依賴套件
npm install

# 啟動開發伺服器
npm run dev

# 建置正式版
npm run build

# 預覽建置結果
npm run preview
```

開發模式下會使用模擬帳號，無需 LINE 登入即可瀏覽介面。模擬帳號沒有 LINE ID token，受 Firestore 規則限制，無法寫入資料或列出「我的群組」。

### LIFF 與設定

- LIFF ID 與對外分享網址邏輯見 `src/config/liff.js`（須與 LINE Developers、Functions 環境變數一致）。
- Firebase 設定見 `src/utils/firebase.js`，請依實際專案替換，勿將含有金鑰的設定提交至公開儲存庫。

---

## 部署（Firebase Hosting + Functions）

前端靜態檔由 `firebase.json` 設定為 `dist` 目錄 SPA 導向：

```bash
npm run build
firebase deploy --only hosting
```

Cloud Functions（LINE Webhook 等）：

```bash
cd functions
npm install
```

在 `functions` 目錄建立 `.env`，填入 `CHANNEL_ACCESS_TOKEN`、`CHANNEL_SECRET`；若要覆寫 LIFF ID 可設定 `LIFF_ID`。其他選填項目：

| 變數                    | 用途                                                     |
| ----------------------- | -------------------------------------------------------- |
| `LINE_LOGIN_CHANNEL_ID` | 驗證 ID token 用的 Channel ID，預設取 `LIFF_ID` 的前半段 |
| `ALLOWED_ORIGINS`       | 額外允許呼叫 Function 的網站來源（逗號分隔）             |
| `MAX_PUSH_RECIPIENTS`   | 單次 Push 人數上限，預設 20；超過就整批不送              |
| `PUSH_DISABLED`         | 設為 `true` 可暫停所有 Push                                |

部署：

```bash
firebase deploy --only functions
```

`functions/index.js` 匯出的 HTTP 端點：

- `lineWebhook`：驗證 LINE 簽章後回覆「打開排程」按鈕
- `lineAuth`：用 LINE ID token 換 Firebase custom token
- `remindPendingUsers`：私訊尚未填寫的成員（同一活動 10 分鐘冷卻）
- `notifyEventFinalized`：私訊定案日期（同樣內容只通知一次）

Firestore 規則：`firestore.rules` 刻意沒寫進 `firebase.json`，避免部署時被連帶發佈。修改後要到 Firebase 主控台的 Firestore「規則」分頁貼上並發布。

---

## 權限說明

- **admin**：群組建立者。可編輯群組、管理成員、刪除群組，並可編輯／刪除任何活動、代填虛擬成員空檔、對任何活動定案。
- **editor**：可編輯成員。可發起活動，對「自己建立」的活動擁有完整管理權（編輯、刪除、定案），並可代填群組內虛擬成員空檔；對他人建立的活動僅能填寫或修改自己的空檔。
- **viewer**：僅可查看。只能查看群組與活動，並填寫／修改自己的空檔，無法建立或編輯活動，也不能定案。

活動的編輯、刪除與定案權限僅限於該活動的建立者（`createdBy`）與群組 admin。

---

## 已知限制與可加強項目

- **權限**：拿到邀請連結的人可以認領任一虛擬成員；知道群組 ID 就能讀取該群組資料。其他缺口見 `firestore.rules` 的註解。
- **活動內容**：已定案時間為簡化選項；尚無完整備註、地點欄位或活動說明區塊，可於詳情／編輯頁擴充。
- **通知**：Push 會消耗官方帳號的每月訊息額度；無活動日前一天等伺服器排程提醒。
- **體驗**：網路或 Firestore 錯誤時尚無完整重試或離線暫存；無群組／活動搜尋與深色模式；無法匯出空檔統計或定案結果為圖片檔。

---

## 授權與備註

本專案為私人使用，未標示授權條款。Firebase 與 LINE 相關設定請依實際專案替換，勿將秘密金鑰或 token 提交至公開儲存庫。
