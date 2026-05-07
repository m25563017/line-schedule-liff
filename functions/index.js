// functions/index.js
// 透過聊天室打開 LIFF 服務頁面，不在聊天室建立活動
// 主揪可發送 LINE Flex：提醒尚未填寫的成員、定案時通知所有成員（不需機器人進群組）
// dotenv 須最先載入；Admin / Firestore 延遲初始化，避免 firebase deploy 分析程式碼時逾時
// （見 https://firebase.google.com/docs/functions/tips#avoid_deployment_timeouts_during_initialization）
require("dotenv").config({ quiet: true });

const functions = require("firebase-functions");
const line = require("@line/bot-sdk");
const admin = require("firebase-admin");

let dbInstance;
function getDb() {
    if (!dbInstance) {
        if (!admin.apps.length) {
            admin.initializeApp();
        }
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

function setCors(res, req) {
    const origin = (req && req.headers && req.headers.origin) || "";
    res.set("Access-Control-Allow-Origin", origin.startsWith("https://liff.line.me") ? origin : "*");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type");
}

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
    const { userId, groupId, eventId } = body;
    if (!userId || !groupId || !eventId) return res.status(400).json({ error: "Missing required fields" });
    try {
        const db = getDb();
        const [eventSnap, groupSnap] = await Promise.all([
            db.doc(`groups/${groupId}/events/${eventId}`).get(),
            db.doc(`groups/${groupId}`).get(),
        ]);
        if (!eventSnap.exists) return res.status(404).json({ error: "Event not found" });
        if (!groupSnap.exists) return res.status(404).json({ error: "Group not found" });
        if (eventSnap.data().createdBy !== userId) return res.status(403).json({ error: "Only the event host can use this" });

        const eventData = eventSnap.data();
        const members = groupSnap.data().members || {};
        const availabilities = eventData.availabilities || {};

        // 篩選「尚未填寫 + 有 LINE 帳號（非虛擬成員）」的成員
        const targetIds = Object.entries(members)
            .filter(([uid, m]) => !m.isVirtual && (availabilities[uid] || []).length === 0)
            .map(([uid]) => uid);

        if (targetIds.length === 0) return res.json({ success: true, sent: 0 });

        const client = getLineClient();
        const flex = createRemindFillFlex(eventData.title || "活動", groupId, eventId);

        const results = await Promise.allSettled(
            targetIds.map((lineUserId) => client.pushMessage(lineUserId, flex))
        );
        const sent = results.filter((r) => r.status === "fulfilled").length;
        const failed = results.filter((r) => r.status === "rejected").length;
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
    const { userId, groupId, eventId } = body;
    if (!userId || !groupId || !eventId) return res.status(400).json({ error: "Missing required fields" });
    try {
        const db = getDb();
        const [eventSnap, groupSnap] = await Promise.all([
            db.doc(`groups/${groupId}/events/${eventId}`).get(),
            db.doc(`groups/${groupId}`).get(),
        ]);
        if (!eventSnap.exists) return res.status(404).json({ error: "Event not found" });
        if (!groupSnap.exists) return res.status(404).json({ error: "Group not found" });
        if (eventSnap.data().createdBy !== userId) return res.status(403).json({ error: "Only the event host can use this" });

        const eventData = eventSnap.data();
        if (!eventData.finalDate) return res.status(400).json({ error: "Event has no final date" });

        const members = groupSnap.data().members || {};

        // 通知所有有 LINE 帳號（非虛擬成員）的成員
        const targetIds = Object.entries(members)
            .filter(([, m]) => !m.isVirtual)
            .map(([uid]) => uid);

        if (targetIds.length === 0) return res.json({ success: true, sent: 0 });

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
        return res.json({ success: true, sent, failed });
    } catch (err) {
        console.error("notifyEventFinalized error", err);
        return res.status(500).json({ error: err.message || "Failed" });
    }
});
