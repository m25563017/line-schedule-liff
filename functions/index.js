// functions/index.js
// 透過聊天室打開 LIFF 服務頁面，不在聊天室建立活動
// 主揪可發送 LINE Flex：提醒尚未填寫的成員、定案時通知所有成員（不需機器人進群組）
// dotenv 須最先載入；Admin / Firestore 延遲初始化，避免 firebase deploy 分析程式碼時逾時
// （見 https://firebase.google.com/docs/functions/tips#avoid_deployment_timeouts_during_initialization）
require("dotenv").config({ quiet: true });

const functions = require("firebase-functions");
const line = require("@line/bot-sdk");
const admin = require("firebase-admin");

// 驗證登入身分（auth）與讀寫資料庫（Firestore）都要用到 Admin，統一從這裡初始化
function ensureAdmin() {
    if (!admin.apps.length) {
        admin.initializeApp();
    }
}

let dbInstance;
function getDb() {
    if (!dbInstance) {
        ensureAdmin();
        dbInstance = admin.firestore();
    }
    return dbInstance;
}

let lineClient;
function getLineClient() {
    if (!lineClient) {
        lineClient = new line.Client({
            channelAccessToken: process.env.CHANNEL_ACCESS_TOKEN,
            channelSecret: process.env.CHANNEL_SECRET,
        });
    }
    return lineClient;
}

const LIFF_ID = process.env.LIFF_ID || "2008922865-iLv6kFaA";

function eventPageUrl(groupId, eventId) {
    return `https://liff.line.me/${LIFF_ID}#/group/${groupId}/event/${eventId}`;
}

const LIFF_URL = `https://liff.line.me/${LIFF_ID}`;

function createOpenServiceMessage() {
    return {
        type: "flex",
        altText: "打開共編排程",
        contents: {
            type: "bubble",
            body: {
                type: "box",
                layout: "vertical",
                contents: [
                    {
                        type: "text",
                        text: "共編排程",
                        weight: "bold",
                        size: "xl",
                        color: "#1DB446",
                    },
                    {
                        type: "text",
                        text: "點擊下方按鈕開啟服務，建立群組、發起活動、與朋友一起喬時間。",
                        wrap: true,
                        color: "#666666",
                        size: "sm",
                        margin: "md",
                    },
                ],
            },
            footer: {
                type: "box",
                layout: "vertical",
                contents: [
                    {
                        type: "button",
                        style: "primary",
                        color: "#1DB446",
                        action: {
                            type: "uri",
                            label: "打開排程",
                            uri: LIFF_URL,
                        },
                    },
                ],
            },
        },
    };
}

// Flex：提醒尚未填寫空檔
function createRemindFillFlex(eventTitle, groupId, eventId) {
    const uri = eventPageUrl(groupId, eventId);
    return {
        type: "flex",
        altText: "請填寫活動空檔",
        contents: {
            type: "bubble",
            body: {
                type: "box",
                layout: "vertical",
                contents: [
                    { type: "text", text: "共編排程 提醒", weight: "bold", size: "sm", color: "#1DB446" },
                    { type: "text", text: eventTitle, weight: "bold", size: "xl", margin: "md", wrap: true },
                    { type: "text", text: "主揪提醒你填寫有空的日期，點下方按鈕前往填寫。", wrap: true, color: "#666666", size: "sm", margin: "md" },
                ],
            },
            footer: {
                type: "box",
                layout: "vertical",
                contents: [
                    { type: "button", style: "primary", color: "#1DB446", action: { type: "uri", label: "去填寫", uri } },
                ],
            },
        },
    };
}

// Flex：定案日期＋時間通知
function createFinalizedFlex(eventTitle, finalDate, finalTime, groupId, eventId) {
    const uri = eventPageUrl(groupId, eventId);
    const displayDate = finalDate.replace(/-/g, " / ");
    const dateTimeText = finalTime
        ? `定案：${displayDate} ${finalTime}`
        : `定案日期：${displayDate}`;
    return {
        type: "flex",
        altText: "活動日期已定案",
        contents: {
            type: "bubble",
            body: {
                type: "box",
                layout: "vertical",
                contents: [
                    { type: "text", text: "共編排程 定案通知", weight: "bold", size: "sm", color: "#1DB446" },
                    { type: "text", text: eventTitle, weight: "bold", size: "xl", margin: "md", wrap: true },
                    { type: "text", text: dateTimeText, weight: "bold", size: "lg", margin: "md" },
                    { type: "text", text: "已由主揪拍板，點下方可查看活動。", wrap: true, color: "#666666", size: "sm", margin: "sm" },
                ],
            },
            footer: {
                type: "box",
                layout: "vertical",
                contents: [
                    { type: "button", style: "primary", color: "#1DB446", action: { type: "uri", label: "查看活動", uri } },
                ],
            },
        },
    };
}

// 只放行自己的網站來源。CORS 本身擋不住 curl 這類非瀏覽器請求（真正的防線是下面的身分驗證），
// 但可以避免別人的網頁在使用者的瀏覽器裡偷打我們的 Function。
// 若 LIFF 的 Endpoint URL 用的是自訂網域，要在 functions/.env 的 ALLOWED_ORIGINS 補上（逗號分隔）。
const ALLOWED_ORIGINS = new Set([
    "https://line-schedule-liff.web.app",
    "https://line-schedule-liff.firebaseapp.com",
    "https://liff.line.me",
    "http://localhost:5173",
    ...(process.env.ALLOWED_ORIGINS || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
]);

function setCors(res, req) {
    const origin = (req && req.headers && req.headers.origin) || "";
    if (ALLOWED_ORIGINS.has(origin)) {
        res.set("Access-Control-Allow-Origin", origin);
        // 回傳值會隨來源不同，告訴快取不要把 A 網站的回應給 B 網站用
        res.set("Vary", "Origin");
    }
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

// 從 Authorization: Bearer <Firebase ID token> 取出已驗證的使用者 uid。
// 為什麼：uid 就是 lineAuth 換 token 時放進去的 LINE userId，由 Google 簽章保證，
// 比前端自己傳的 userId 可信。驗不過回傳 null，由呼叫端回 401。
async function verifyCaller(req) {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || "");
    if (!match) return null;
    try {
        ensureAdmin();
        const decoded = await admin.auth().verifyIdToken(match[1]);
        // 匿名登入（上傳封面用）的 token 也驗得過，但它的 uid 不是 LINE userId，不能當身分
        if (decoded.firebase?.sign_in_provider === "anonymous") return null;
        return decoded.uid;
    } catch {
        return null;
    }
}

// 催填通知的冷卻時間。為什麼：每則 Push 都吃 LINE 官方帳號的每月額度（輕用量約 200 則），
// 主揪連按幾次就會燒光，所以同一活動限制間隔。
const REMIND_COOLDOWN_MS = 10 * 60 * 1000;

// Push 是按「每個收件人一則」計入官方帳號額度，群組人數多時一次按鈕就會燒掉一大把。
// 上限可用環境變數調整；超過就整批不送（不是只送前 N 個，否則誰收到誰沒收到會很難解釋）。
// PUSH_DISABLED=true 是緊急開關：額度快爆時不用改程式，改 functions/.env 重新部署即可。
const MAX_PUSH_RECIPIENTS = Number(process.env.MAX_PUSH_RECIPIENTS) || 20;
const isPushDisabled = () => process.env.PUSH_DISABLED === "true";

// 回傳錯誤字串代表不能送；null 代表可以送
function checkPushAllowed(targetCount) {
    if (isPushDisabled()) return "push-disabled";
    if (targetCount > MAX_PUSH_RECIPIENTS) return "too-many-recipients";
    return null;
}

// 用交易搶「發送名額」：兩個人同時按時只有一個能通過，避免重複推播。
// 名額資訊（上次發送時間／已通知的定案內容）寫在活動文件上，由 Admin 寫入。
async function claimRemindSlot(eventRef) {
    return getDb().runTransaction(async (tx) => {
        const snap = await tx.get(eventRef);
        const lastMs = snap.get("lastRemindPushAt")?.toMillis?.() ?? 0;
        const waitMs = lastMs + REMIND_COOLDOWN_MS - Date.now();
        if (waitMs > 0) return { ok: false, retryAfterSec: Math.ceil(waitMs / 1000) };
        tx.update(eventRef, {
            lastRemindPushAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        return { ok: true };
    });
}

// 定案通知以「日期 + 時間」當記號：同樣內容只通知一次，主揪改了日期才會再通知
async function claimFinalizeSlot(eventRef, key) {
    return getDb().runTransaction(async (tx) => {
        const snap = await tx.get(eventRef);
        if (snap.get("lastFinalizePushKey") === key) return { ok: false };
        tx.update(eventRef, { lastFinalizePushKey: key });
        return { ok: true };
    });
}

// LIFF ID 的格式是「Channel ID-隨機碼」，LINE 驗證 ID token 時要帶的是 Channel ID
const LINE_LOGIN_CHANNEL_ID =
    process.env.LINE_LOGIN_CHANNEL_ID || LIFF_ID.split("-")[0];

// 用 LINE 登入的 ID token 換 Firebase custom token。
// 為什麼：之後 Firestore 規則與推播 Function 都靠 request.auth.uid 認人，
// 不能再相信前端自己傳來的 userId。uid 直接用 LINE userId（sub），
// 這樣能和現有資料的 memberIds 對得上。
exports.lineAuth = functions.https.onRequest(async (req, res) => {
    setCors(res, req);
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    let body;
    try {
        body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    } catch {
        return res.status(400).json({ error: "Invalid JSON" });
    }
    const { idToken } = body;
    if (!idToken || typeof idToken !== "string") {
        return res.status(400).json({ error: "Missing idToken" });
    }

    try {
        // 交給 LINE 官方驗證簽章、有效期限、client_id 是否為本 channel
        const verifyRes = await fetch("https://api.line.me/oauth2/v2.1/verify", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                id_token: idToken,
                client_id: LINE_LOGIN_CHANNEL_ID,
            }),
        });
        if (!verifyRes.ok) {
            return res.status(401).json({ error: "Invalid LINE ID token" });
        }
        const claims = await verifyRes.json();
        const lineUserId = claims.sub;
        if (!lineUserId) return res.status(401).json({ error: "Invalid LINE ID token" });

        ensureAdmin();
        const customToken = await admin.auth().createCustomToken(lineUserId);
        return res.json({ customToken });
    } catch (err) {
        console.error("lineAuth error", err);
        return res.status(500).json({ error: "Failed" });
    }
});

exports.lineWebhook = functions.https.onRequest(async (req, res) => {
    // 驗證 LINE 來源簽名，防止偽造 webhook
    const signature = req.headers["x-line-signature"];
    if (
        !signature ||
        !line.validateSignature(req.rawBody, process.env.CHANNEL_SECRET, signature)
    ) {
        return res.status(403).json({ error: "Invalid signature" });
    }

    const client = getLineClient();
    const events = req.body.events || [];
    const results = await Promise.all(
        events.map(async (event) => {
            try {
                // 加好友時：歡迎訊息 + 打開服務按鈕
                if (event.type === "follow") {
                    return client.replyMessage(
                        event.replyToken,
                        createOpenServiceMessage(),
                    );
                }
                // 收到文字訊息時：引導用戶點按鈕打開 LIFF 服務頁面
                if (event.type === "message" && event.message.type === "text") {
                    return client.replyMessage(
                        event.replyToken,
                        createOpenServiceMessage(),
                    );
                }
            } catch (err) {
                console.error("Webhook reply error", err);
            }
            return Promise.resolve(null);
        }),
    );
    res.json(results);
});

exports.remindPendingUsers = functions.https.onRequest(async (req, res) => {
    setCors(res, req);
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    let body;
    try {
        body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    } catch {
        return res.status(400).json({ error: "Invalid JSON" });
    }
    // 身分一律用驗證過的 token，不再讀 body 裡的 userId（那是前端自己填的，可偽造）
    const callerId = await verifyCaller(req);
    if (!callerId) return res.status(401).json({ error: "Unauthorized" });
    const { groupId, eventId } = body;
    if (typeof groupId !== "string" || typeof eventId !== "string" || !groupId || !eventId) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    try {
        const db = getDb();
        const eventRef = db.doc(`groups/${groupId}/events/${eventId}`);
        const [eventSnap, groupSnap] = await Promise.all([
            eventRef.get(),
            db.doc(`groups/${groupId}`).get(),
        ]);
        if (!eventSnap.exists) return res.status(404).json({ error: "Event not found" });
        if (!groupSnap.exists) return res.status(404).json({ error: "Group not found" });
        // 與前端 canManageEvent 一致：活動發起人或群組建立者可以催填
        if (
            eventSnap.data().createdBy !== callerId &&
            groupSnap.data().createdBy !== callerId
        ) {
            return res.status(403).json({ error: "Only the event host or group owner can use this" });
        }

        const eventData = eventSnap.data();
        const members = groupSnap.data().members || {};
        const availabilities = eventData.availabilities || {};

        // 篩選「尚未填寫 + 有 LINE 帳號（非虛擬成員）」的成員
        const targetIds = Object.entries(members)
            // 排除按按鈕的本人：他自己知道要催，不需要再收一則吃額度的訊息
            .filter(([uid, m]) => uid !== callerId && !m.isVirtual && (availabilities[uid] || []).length === 0)
            .map(([uid]) => uid);

        if (targetIds.length === 0) return res.json({ success: true, sent: 0 });

        const blocked = checkPushAllowed(targetIds.length);
        if (blocked) {
            return res.status(blocked === "push-disabled" ? 503 : 422).json({ error: blocked, max: MAX_PUSH_RECIPIENTS });
        }

        // 沒人需要通知時不占冷卻名額，所以放在上面那行之後
        const slot = await claimRemindSlot(eventRef);
        if (!slot.ok) {
            res.set("Retry-After", String(slot.retryAfterSec));
            return res.status(429).json({ error: "Too many reminders", retryAfterSec: slot.retryAfterSec });
        }

        const client = getLineClient();
        const flex = createRemindFillFlex(eventData.title || "活動", groupId, eventId);

        const results = await Promise.allSettled(
            targetIds.map((lineUserId) => client.pushMessage(lineUserId, flex))
        );
        const sent = results.filter((r) => r.status === "fulfilled").length;
        const failed = results.filter((r) => r.status === "rejected").length;
        // 留下用量紀錄：到 Cloud Functions 日誌搜 "[push-usage]" 就能估出每月燒了多少則
        console.log(`[push-usage] remind group=${groupId} event=${eventId} sent=${sent} failed=${failed}`);
        return res.json({ success: true, sent, failed });
    } catch (err) {
        console.error("remindPendingUsers error", err);
        return res.status(500).json({ error: err.message || "Failed" });
    }
});

exports.notifyEventFinalized = functions.https.onRequest(async (req, res) => {
    setCors(res, req);
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
    let body;
    try {
        body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    } catch {
        return res.status(400).json({ error: "Invalid JSON" });
    }
    // 身分一律用驗證過的 token，不再讀 body 裡的 userId（那是前端自己填的，可偽造）
    const callerId = await verifyCaller(req);
    if (!callerId) return res.status(401).json({ error: "Unauthorized" });
    const { groupId, eventId } = body;
    if (typeof groupId !== "string" || typeof eventId !== "string" || !groupId || !eventId) {
        return res.status(400).json({ error: "Missing required fields" });
    }
    try {
        const db = getDb();
        const eventRef = db.doc(`groups/${groupId}/events/${eventId}`);
        const [eventSnap, groupSnap] = await Promise.all([
            eventRef.get(),
            db.doc(`groups/${groupId}`).get(),
        ]);
        if (!eventSnap.exists) return res.status(404).json({ error: "Event not found" });
        if (!groupSnap.exists) return res.status(404).json({ error: "Group not found" });
        // 與前端 canDecideFinalDate 一致：只有活動發起人能定案，也只有他能觸發定案通知
        if (eventSnap.data().createdBy !== callerId) {
            return res.status(403).json({ error: "Only the event host can use this" });
        }

        const eventData = eventSnap.data();
        if (!eventData.finalDate) return res.status(400).json({ error: "Event has no final date" });

        const members = groupSnap.data().members || {};

        // 通知所有有 LINE 帳號（非虛擬成員）的成員
        const targetIds = Object.entries(members)
            // 排除定案的本人，理由同催填
            .filter(([uid, m]) => uid !== callerId && !m.isVirtual)
            .map(([uid]) => uid);

        if (targetIds.length === 0) return res.json({ success: true, sent: 0 });

        const blocked = checkPushAllowed(targetIds.length);
        if (blocked) {
            return res.status(blocked === "push-disabled" ? 503 : 422).json({ error: blocked, max: MAX_PUSH_RECIPIENTS });
        }

        const slot = await claimFinalizeSlot(
            eventRef,
            `${eventData.finalDate}|${eventData.finalTime || ""}`,
        );
        if (!slot.ok) return res.json({ success: true, sent: 0, skipped: "already-notified" });

        const client = getLineClient();
        const flex = createFinalizedFlex(
            eventData.title || "活動",
            eventData.finalDate,
            eventData.finalTime || "",
            groupId,
            eventId
        );

        const results = await Promise.allSettled(
            targetIds.map((lineUserId) => client.pushMessage(lineUserId, flex))
        );
        const sent = results.filter((r) => r.status === "fulfilled").length;
        const failed = results.filter((r) => r.status === "rejected").length;
        console.log(`[push-usage] finalize group=${groupId} event=${eventId} sent=${sent} failed=${failed}`);
        return res.json({ success: true, sent, failed });
    } catch (err) {
        console.error("notifyEventFinalized error", err);
        return res.status(500).json({ error: err.message || "Failed" });
    }
});
