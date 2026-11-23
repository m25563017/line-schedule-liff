<script setup>
import { ref, onMounted, provide, watch, computed } from "vue";
import liff from "@line/liff";
import { useNotify } from "@pieda/core";
import { LIFF_ID } from "./config/liff";
import { signInFirebaseWithLine } from "./utils/firebase";
import { lineProfileRef } from "./lineProfile";
import defaultAvatar from "@/assets/img/default-avatar.png";

// 一律將 LIFF 實例掛到全域，避免子元件使用 window.liff 時取得不到物件
globalThis.liff = liff;

const profile = ref(null);
const isLiffReady = ref(false);
const errorMessage = ref("");
const $notify = useNotify();

watch(
    profile,
    (v) => {
        lineProfileRef.value = v;
    },
    { immediate: true },
);

const isLineLoggedIn = computed(() => !!profile.value);

function loginLine() {
    if (isDev) {
        $notify.alert({
            title: "開發模式",
            message: "請在正式環境使用 LINE 登入。",
            variant: "info",
        });
        return;
    }
    liff.login();
}

provide("userProfile", profile);
provide("isLineLoggedIn", isLineLoggedIn);
provide("loginLine", loginLine);

const isDev = import.meta.env.DEV; // loginLine 於執行期讀取即可

onMounted(async () => {
    try {
        // 開發模式
        if (isDev) {
            console.log("🔧 開發模式：使用模擬帳號");
            // 模擬網路延遲
            setTimeout(() => {
                // 測試錯誤畫面：解除下面這行的註解試試看
                // errorMessage.value = "模擬連線逾時，請檢查網路";

                if (!errorMessage.value) {
                    profile.value = {
                        userId: "test_user_001",
                        displayName: "使用者",
                        pictureUrl: defaultAvatar,
                        statusMessage: "測試中...",
                    };
                    isLiffReady.value = true;
                }
            }, 800);
            return;
        }

        // 2. 正式環境 LIFF 初始化
        await liff.init({ liffId: LIFF_ID });

        // 處理路由 hash (解決 LIFF 轉址問題)
        const path = window.location.pathname;
        if (path && path !== "/" && !window.location.hash) {
            window.location.hash = path;
        }

        if (liff.isLoggedIn()) {
            profile.value = await liff.getProfile();

            // 用 LINE 的 ID token 換 Firebase 身分，要等它完成才顯示畫面：
            // 之後 Firestore 規則靠這個身分放行，若畫面先載入、登入還沒好，
            // 頁面一開始的讀取會被規則擋下。曾登入過的裝置 Firebase 會記住身分，
            // 幾乎是立刻完成，只有第一次登入需要等後端換 token。
            // 失敗不擋使用者進入（只是需要身分的操作會被拒絕）。
            const idToken = liff.getIDToken();
            if (idToken) {
                try {
                    await signInFirebaseWithLine({
                        idToken,
                        lineUserId: profile.value.userId,
                    });
                } catch (e) {
                    console.warn("Firebase 登入失敗", e);
                }
            } else {
                // 取不到代表 LIFF 沒勾 openid scope，要到 LINE Developers 後台開
                console.warn("取不到 LINE ID token，請確認 LIFF 已啟用 openid scope");
            }
        }
        // 未登入仍可使用（訪客／機器人連結）；需加入或編輯時再呼叫 loginLine()
        isLiffReady.value = true;
    } catch (err) {
        // 捕捉錯誤
        console.error("LIFF Init Error", err);
        $notify.alert({
            title: "系統通知",
            message: "發生錯誤，請稍後再試。",
            variant: "error",
        });
    }
});
</script>

<template>
    <div
        class="tw:h-screen tw:w-full tw:flex tw:flex-col tw:bg-gray-50 tw:overflow-hidden"
    >
        <div
            v-if="errorMessage"
            class="tw:flex-1 tw:flex tw:flex-col tw:justify-center tw:items-center tw:p-6 tw:text-center"
        >
            <div class="tw:text-6xl tw:mb-4">
                <svg
                    class="tw:w-16 tw:h-16 tw:mx-auto"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                >
                    <circle
                        cx="12"
                        cy="12"
                        r="9"
                        class="tw:text-gray-300"
                        fill="currentColor"
                    />
                    <path
                        d="M9 9l-1.5-1.5M9 7.5L7.5 9M15 9l1.5-1.5M15 7.5L16.5 9"
                        stroke="#fff"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    />
                    <path
                        d="M9 15c.6-.7 1.6-1.2 3-1.2s2.4.5 3 1.2"
                        stroke="#fff"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                    />
                </svg>
            </div>
            <h3 class="tw:text-xl tw:font-bold tw:text-gray-800 tw:mb-2">
                糟糕，出錯了
            </h3>
            <p class="tw:text-gray-500 tw:mb-6">{{ errorMessage }}</p>

            <button
                @click="window.location.reload()"
                class="tw:bg-gray-800 tw:text-white tw:px-6 tw:py-2 tw:rounded-full tw:font-bold active:tw:scale-95 tw:transition"
            >
                重新整理
            </button>
        </div>

        <div
            v-else-if="!isLiffReady"
            class="tw:flex-1 tw:flex tw:flex-col tw:justify-center tw:items-center tw:text-gray-500"
        >
            <div
                class="tw:animate-spin tw:rounded-full tw:h-10 tw:w-10 tw:border-b-2 tw:border-green-500 tw:mb-4"
            ></div>
            <p class="tw:animate-pulse">系統載入中...</p>
        </div>

        <div
            v-else
            class="tw:flex-1 tw:min-h-0 tw:flex tw:flex-col tw:overflow-hidden"
        >
            <main
                class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:relative tw:w-full"
            >
                <router-view></router-view>
            </main>
        </div>
    </div>
</template>
