import { ensureSignedIn, FUNCTIONS_BASE } from "./firebase";

// 身分改由 Firebase ID token 證明（後端驗證後取得 uid），不再由前端傳 userId。
// 為什麼：userId 是前端自己填的，誰都能偽造成主揪去觸發推播、燒掉 LINE 訊息額度。
async function postWithAuth(path, body) {
    const user = await ensureSignedIn();
    const idToken = await user.getIdToken();
    const res = await fetch(`${FUNCTIONS_BASE}${path}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export function callRemindPendingUsers({ groupId, eventId }) {
    return postWithAuth("/remindPendingUsers", { groupId, eventId });
}

export function callNotifyEventFinalized({ groupId, eventId }) {
    return postWithAuth("/notifyEventFinalized", { groupId, eventId });
}
