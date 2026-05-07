const FUNCTIONS_BASE = "https://us-central1-line-schedule-liff.cloudfunctions.net";

export async function callRemindPendingUsers({ userId, groupId, eventId }) {
    const res = await fetch(`${FUNCTIONS_BASE}/remindPendingUsers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, groupId, eventId }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}

export async function callNotifyEventFinalized({ userId, groupId, eventId }) {
    const res = await fetch(`${FUNCTIONS_BASE}/notifyEventFinalized`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, groupId, eventId }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
}
