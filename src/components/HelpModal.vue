<script setup>
import { ref, watch, onMounted, onUnmounted } from "vue";
import { Swiper, SwiperSlide } from "swiper/vue";
import { Pagination, Autoplay } from "swiper/modules";
import "swiper/css";
import "swiper/css/pagination";

import welcome from "@/assets/img/help/1.png";
import createGroup from "@/assets/img/help/2.png";
import createEvent from "@/assets/img/help/3.png";
import inviteMember from "@/assets/img/help/4.png";
import selectDate from "@/assets/img/help/5.gif";
import decideDate from "@/assets/img/help/6.gif";
import enjoyParty from "@/assets/img/help/7.png";

const props = defineProps({
    modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue"]);

const swiperModules = [Pagination, Autoplay];

const introSlides = [
    {
        title: "歡迎來到 揪吉！",
        text: "「如果不刻意安排，或許我們就不會再見。」長大後才發現，聚會不再是理所當然。謝謝願意為了見面而努力的我們，讓揪吉幫你，把這份珍惜化作具體的約定。",
        image: welcome,
    },
    {
        title: "建立群組",
        text: "按「建立群組」，填好名稱、封面與成員名單，至少要 2 位成員（含你）。還沒加入的朋友，先用名字建一個「虛擬成員」幫他占位。",
        image: createGroup,
    },
    {
        title: "邀請朋友",
        text: "在群組頁按「邀請成員」，傳送 LINE 邀請卡片或複製連結。朋友點開後登入 LINE，選出「你是哪一位」再按「加入一起選日子！」，幫他代填過的空檔也會一起轉過去。",
        image: inviteMember,
    },
    {
        title: "發起活動",
        text: "在群組頁按「發起活動」，填標題、起始月份和開放幾個月（最多 3 個月）。有「可編輯」以上權限的成員都能發起。",
        image: createEvent,
    },
    {
        title: "勾選空檔",
        text: "在活動頁按「我要選日子」，點選你有空的日期，再按「確認送出」。月曆會標出台灣國定假日，點任一天能看到誰有空。定案前都可以回來改。",
        image: selectDate,
    },
    {
        title: "拍板定案",
        text: "揪吉會統計最多人有空的前三名。有人還沒填，發起人或主揪可以按「發送提醒到 LINE」催一下。最後由活動發起人按「決定日期」，時間可填可不填；定案後空檔就鎖定了。",
        image: decideDate,
    },
    {
        title: "享受相聚",
        text: "所有的「有空」，都是因為我們在乎彼此。剩下的，就讓我們把時間留給見面時的擁抱，一起開心享受聚會吧！",
        image: enjoyParty,
    },
];

// 常見問題獨立成一個分頁：這些是「遇到才會想查」的內容，和教學擠在同一頁會把教學圖片擠到畫面外。
const faqs = [
    {
        q: "之後要怎麼打開揪吉？",
        a: "把揪吉的 LINE 官方帳號加為好友，點聊天室裡的「打開排程」按鈕就能進入。找不到按鈕的話，隨便傳一句話給它，它會再給你一次。",
    },
    {
        q: "不同身分各能做什麼？",
        a: "主揪（群組建立者）可以管理群組與成員、編輯或刪除任何活動、替虛擬成員代填空檔；定案日期則只有該活動的發起人能決定。可編輯的成員可以發起活動，對自己建立的活動有完整管理權，也能替虛擬成員代填空檔。僅查看的成員只能查看，並填寫自己的空檔。",
    },
    {
        q: "朋友沒有 LINE 怎麼辦？",
        a: "主揪可以先幫他建一個虛擬成員，並替他代填空檔，這樣統計時就不會漏掉他。他之後想加入，點邀請連結認領這個名字就行。",
    },
    {
        q: "空檔填錯了可以改嗎？",
        a: "活動定案之前都可以回來修改。一旦定案，成員就不能再改自己的空檔。",
    },
    {
        q: "活動可以編輯或刪除嗎？",
        a: "可以。活動的建立者和群組主揪，能編輯活動（標題、月份、清除已填資料）或刪除活動。",
    },
    {
        q: "畫面看起來沒更新？",
        a: "在畫面頂端往下拉，就會重新整理。",
    },
];

const tabs = [
    { key: "intro", label: "新手教學" },
    { key: "faq", label: "常見問題" },
];
const activeTab = ref("intro");

function close() {
    emit("update:modelValue", false);
}

function onKeydown(e) {
    if (e.key === "Escape" && props.modelValue) close();
}

watch(
    () => props.modelValue,
    (open) => {
        // 每次重新打開都從新手教學開始
        if (open) activeTab.value = "intro";
        document.body.style.overflow = open ? "hidden" : "";
    },
    { immediate: true },
);

onMounted(() => {
    window.addEventListener("keydown", onKeydown);
});

onUnmounted(() => {
    window.removeEventListener("keydown", onKeydown);
    document.body.style.overflow = "";
});
</script>

<template>
    <Teleport to="body">
        <div
            v-if="modelValue"
            class="tw:fixed tw:inset-0 tw:z-200 tw:flex tw:items-center tw:justify-center tw:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="help-modal-title"
        >
            <div
                class="tw:absolute tw:inset-0 tw:bg-black/50 tw:backdrop-blur-[2px]"
                aria-hidden="true"
                @click="close"
            />

            <!-- 高度固定、內容各自在分頁內捲動：原本整塊置中，內容超出時上緣會被切掉且捲不到 -->
            <div
                class="tw:relative tw:z-10 tw:w-full tw:max-w-md tw:h-[min(92dvh,720px)] tw:flex tw:flex-col tw:min-h-0"
                @click.stop
            >
                <h2 id="help-modal-title" class="tw:sr-only">使用幫助</h2>
                <div
                    class="tw:shrink-0 tw:flex tw:gap-1 tw:mx-auto tw:mb-3 tw:p-1 tw:rounded-full tw:bg-white/20"
                    role="tablist"
                >
                    <button
                        v-for="tab in tabs"
                        :key="tab.key"
                        type="button"
                        role="tab"
                        :aria-selected="activeTab === tab.key"
                        class="tw:px-4 tw:py-1.5 tw:rounded-full tw:text-sm tw:font-bold tw:transition"
                        :class="
                            activeTab === tab.key
                                ? 'tw:bg-white tw:text-gray-800'
                                : 'tw:text-white'
                        "
                        @click="activeTab = tab.key"
                    >
                        {{ tab.label }}
                    </button>
                </div>

                <!-- 用 v-show 而不是 v-if，切去看常見問題再回來，教學會停在原本那一頁 -->
                <div v-show="activeTab === 'intro'" class="tw:flex-1 tw:min-h-0">
                    <Swiper
                        class="help-intro-swiper tw:w-full tw:h-full"
                        :modules="swiperModules"
                        :slides-per-view="1"
                        :space-between="0"
                        :pagination="{ clickable: true, dynamicBullets: true }"
                    >
                        <SwiperSlide v-for="(slide, i) in introSlides" :key="i">
                            <div class="tw:h-full tw:flex tw:flex-col tw:pb-8">
                                <!-- 圖片吃掉文字以外的剩餘高度，整張等比縮小，不裁切 -->
                                <div class="tw:relative tw:flex-1 tw:min-h-0">
                                    <img
                                        :src="slide.image"
                                        :alt="slide.title"
                                        class="tw:absolute tw:inset-0 tw:w-full tw:h-full tw:object-contain"
                                    />
                                </div>
                                <div
                                    class="tw:shrink-0 tw:max-h-[45%] tw:overflow-y-auto tw:pt-4 tw:px-4 tw:text-center"
                                >
                                    <h3
                                        class="tw:text-base tw:font-bold tw:text-white tw:mb-2"
                                    >
                                        {{ slide.title }}
                                    </h3>
                                    <p
                                        class="tw:text-sm tw:text-white tw:leading-relaxed tw:text-left"
                                    >
                                        {{ slide.text }}
                                    </p>
                                    <p class="tw:text-[11px] tw:text-white tw:mt-3">
                                        {{ i + 1 }} / {{ introSlides.length }}
                                    </p>
                                </div>
                            </div>
                        </SwiperSlide>
                    </Swiper>
                </div>

                <div
                    v-show="activeTab === 'faq'"
                    class="tw:flex-1 tw:min-h-0 tw:overflow-y-auto tw:overscroll-contain tw:px-4"
                >
                    <details
                        v-for="(faq, i) in faqs"
                        :key="i"
                        class="tw:border-b tw:border-white/30 tw:py-3"
                    >
                        <summary
                            class="tw:text-sm tw:font-bold tw:text-white tw:cursor-pointer"
                        >
                            {{ faq.q }}
                        </summary>
                        <p
                            class="tw:text-sm tw:text-white/90 tw:leading-relaxed tw:mt-2"
                        >
                            {{ faq.a }}
                        </p>
                    </details>
                </div>

                <button
                    type="button"
                    class="tw:shrink-0 tw:self-center tw:mt-3 tw:text-white/90 tw:text-sm tw:font-bold tw:underline tw:decoration-white/50 tw:underline-offset-2"
                    @click="close"
                >
                    關閉
                </button>
            </div>
        </div>
    </Teleport>
</template>

<style scoped>
.help-intro-swiper :deep(.swiper-pagination) {
    bottom: 8px;
}

.help-intro-swiper :deep(.swiper-pagination-bullet) {
    background: var(--color-gray);
    opacity: 1;
}

.help-intro-swiper :deep(.swiper-pagination-bullet-active) {
    background: #ff9c1a;
}
</style>
