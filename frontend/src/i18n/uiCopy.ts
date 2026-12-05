export type UiLangId = "EN" | "ZH" | "MS" | "TA";

export interface UiStrings {
  liveConnected: string;
  connecting: string;
  sessionEnded: string;
  offline: string;
  mrtNormal: string;
  mrtDisrupted: string;
  seniorMode: string;
  demoControls: string;
  tapOrbToStart: string;
  listening: string;
  speakingHint: string;
  interrupted: string;
  micMuted: string;
  mapTitle: string;
  mapSubtitle: string;
  crowdTitle: string;
  crowdAllSmooth: string;
  reportDelayBtn: string;
  transcriptTitle: string;
  prevTranscriptTitle: string;
  typePlaceholder: string;
  sendBtn: string;
  rerouteTitle: string;
  rerouteSubtitle: string;
  tapScenario: string;
  stepByStepBtn: string;
  liftHint: string;
  busBoardTitle: string;
  busBoardSubtitle: string;
  samplePreview: string;
  readRoute: string;
  readBuses: string;
  rerouteChips: readonly string[];
  busChips: readonly string[];
}

export const UI_COPY: Record<UiLangId, UiStrings> = {
  EN: {
    liveConnected: "Live Connected",
    connecting: "Connecting...",
    sessionEnded: "Session Ended",
    offline: "Offline",
    mrtNormal: "MRT Normal",
    mrtDisrupted: "MRT Disrupted",
    seniorMode: "Senior / Low-Vision",
    demoControls: "Demo Controls",
    tapOrbToStart: "Tap Orb to Start Voice",
    listening: "Listening...",
    speakingHint: "Speaking — Speak to interrupt",
    interrupted: "Interrupted!",
    micMuted: "Mic Muted",
    mapTitle: "Interactive Singapore MRT Map (LTA 2026)",
    mapSubtitle: "Tap 2 stations for A → B routing · Amber = ≤30m Delay · Red = Alert",
    crowdTitle: "Crowdsourced Delays (≤30m)",
    crowdAllSmooth: "All lines running smoothly (last 30m)",
    reportDelayBtn: "Report ≤30m Delay",
    transcriptTitle: "Live Multilingual Transcript",
    prevTranscriptTitle: "Previous Session Transcript",
    typePlaceholder: "Type a route or bus stop...",
    sendBtn: "Send",
    rerouteTitle: "Recommended Reroute",
    rerouteSubtitle: "OneMap Public Transport Routing",
    tapScenario: "Tap a scenario to simulate instant rerouting:",
    stepByStepBtn: "Step-by-Step Guidance",
    liftHint: "Lift & barrier-free exit available at interchange",
    busBoardTitle: "Live Bus Arrival Board",
    busBoardSubtitle: "LTA DataMall v3 ETAs & Crowd Load",
    samplePreview: "SAMPLE PREVIEW",
    readRoute: "Read Route",
    readBuses: "Read Buses",
    rerouteChips: [
      "NSL breakdown: Orchard → Marina Bay",
      "Woodlands → Labrador Park travel time",
    ],
    busChips: [
      "Check Bus Stop 09048",
      "Check buses near Kent Ridge MRT",
    ],
  },
  ZH: {
    liveConnected: "实时已连接",
    connecting: "连接中...",
    sessionEnded: "会话已结束",
    offline: "离线",
    mrtNormal: "地铁正常",
    mrtDisrupted: "地铁延误",
    seniorMode: "乐龄 / 低视力模式",
    demoControls: "演示控制",
    tapOrbToStart: "点击麦克风开始语音",
    listening: "正在聆听...",
    speakingHint: "播报中 — 随时说话可打断",
    interrupted: "已打断！",
    micMuted: "麦克风已静音",
    mapTitle: "新加坡交互式地铁图 (LTA 2026)",
    mapSubtitle: "点击两个站点规划 A → B 路线 · 琥珀色 = ≤30分钟延误 · 红色 = 故障",
    crowdTitle: "乘客众包延误报告 (≤30分钟)",
    crowdAllSmooth: "过去30分钟全线运行顺畅",
    reportDelayBtn: "报告 ≤30分钟延误",
    transcriptTitle: "实时多语言对话记录",
    prevTranscriptTitle: "上次会话记录",
    typePlaceholder: "输入路线或巴士站编号...",
    sendBtn: "发送",
    rerouteTitle: "推荐改道路线",
    rerouteSubtitle: "OneMap 公共交通实时规划",
    tapScenario: "点击下方场景立即模拟改道：",
    stepByStepBtn: "分步乘车指引",
    liftHint: "换乘站提供无障碍电梯与平缓出口",
    busBoardTitle: "实时巴士到站看板",
    busBoardSubtitle: "LTA DataMall v3 到站时间与载客量",
    samplePreview: "示例预览",
    readRoute: "朗读路线",
    readBuses: "朗读巴士",
    rerouteChips: [
      "中文问路: 从乌节路去滨海湾",
      "从兀兰到拉布拉多公园要多久？",
    ],
    busChips: [
      "查询巴士站 09048 到站时间",
      "查询肯特岗地铁站附近巴士",
    ],
  },
  MS: {
    liveConnected: "Disambung Langsung",
    connecting: "Menyambung...",
    sessionEnded: "Sesi Tamat",
    offline: "Luar Talian",
    mrtNormal: "MRT Normal",
    mrtDisrupted: "MRT Terganggu",
    seniorMode: "Mod Warga Emas",
    demoControls: "Kawalan Demo",
    tapOrbToStart: "Ketik Orb untuk Mula Suara",
    listening: "Sedang Mendengar...",
    speakingHint: "Bercakap — Cakap untuk mencelah",
    interrupted: "Dicelah!",
    micMuted: "Mikrofon Dibisukan",
    mapTitle: "Peta MRT Singapura Interaktif (LTA 2026)",
    mapSubtitle: "Ketik 2 stesen untuk laluan A → B · Ambar = ≤30m · Merah = Gangguan",
    crowdTitle: "Laporan Kelewatan Komuniti (≤30m)",
    crowdAllSmooth: "Semua laluan lancar (30m terkini)",
    reportDelayBtn: "Lapor Kelewatan ≤30m",
    transcriptTitle: "Transkrip Pelbagai Bahasa Langsung",
    prevTranscriptTitle: "Transkrip Sesi Terdahulu",
    typePlaceholder: "Taip laluan atau kod hentian bas...",
    sendBtn: "Hantar",
    rerouteTitle: "Laluan Alternatif Disyorkan",
    rerouteSubtitle: "Perancangan Pengangkutan Awam OneMap",
    tapScenario: "Ketik senario untuk simulasi laluan segera:",
    stepByStepBtn: "Panduan Langkah demi Langkah",
    liftHint: "Lif & laluan tanpa halangan tersedia di stesen pertukaran",
    busBoardTitle: "Papan Ketibaan Bas Langsung",
    busBoardSubtitle: "Masa Ketibaan & Muatan LTA DataMall v3",
    samplePreview: "PRATONTON CONTOH",
    readRoute: "Baca Laluan",
    readBuses: "Baca Bas",
    rerouteChips: [
      "Laluan bas dari Orchard ke Marina Bay",
      "Anggaran masa Woodlands ke Labrador Park",
    ],
    busChips: [
      "Melayu: Bas ke Raffles Place",
      "Semak hentian bas 09048",
    ],
  },
  TA: {
    liveConnected: "நேரலை இணைப்பு",
    connecting: "இணைக்கிறது...",
    sessionEnded: "அமர்வு முடிந்தது",
    offline: "ஆஃப்லைன்",
    mrtNormal: "MRT இயல்பு",
    mrtDisrupted: "MRT தடை",
    seniorMode: "மூத்தோர் / குறைந்த பார்வை",
    demoControls: "டெமோ கட்டுப்பாடு",
    tapOrbToStart: "பேச அழுத்தவும்",
    listening: "கேட்கிறது...",
    speakingHint: "பேசுகிறது — இடைமறிக்கப் பேசவும்",
    interrupted: "இடைமறிக்கப்பட்டது!",
    micMuted: "மைக் அணைக்கப்பட்டது",
    mapTitle: "சிங்கப்பூர் MRT வரைபடம் (LTA 2026)",
    mapSubtitle: "A → B வழிக்கு 2 நிலையங்களைத் தட்டவும்",
    crowdTitle: "பயனர் தாமத அறிக்கைகள் (≤30 நிமி)",
    crowdAllSmooth: "அனைத்து ரயில்களும் சீராக உள்ளன",
    reportDelayBtn: "≤30 நிமி தாமதம் புகார்",
    transcriptTitle: "நேரலை பன்மொழி உரையாடல்",
    prevTranscriptTitle: "முந்தைய அமர்வு",
    typePlaceholder: "வழி அல்லது பேருந்து நிறுத்தத்தை உள்ளிடவும்...",
    sendBtn: "அனுப்பு",
    rerouteTitle: "பரிந்துரைக்கப்பட்ட மாற்று வழி",
    rerouteSubtitle: "OneMap பொதுப் போக்குவரத்து வழித்தடம்",
    tapScenario: "உடனடி மாற்று வழிக்கு ஒன்றைத் தட்டவும்:",
    stepByStepBtn: "படிப்படியான வழிகாட்டி",
    liftHint: "மாற்று நிலையத்தில் லிஃப்ட் வசதி உள்ளது",
    busBoardTitle: "நேரலை பேருந்து வருகை பலகை",
    busBoardSubtitle: "LTA DataMall v3 நேரம் & கூட்ட அளவு",
    samplePreview: "மாதிரி காட்சி",
    readRoute: "வழியைப் படி",
    readBuses: "பேருந்தைப் படி",
    rerouteChips: [
      "Orchard முதல் Marina Bay வரை மாற்று வழி",
      "Woodlands முதல் Labrador Park வரை பயண நேரம்",
    ],
    busChips: [
      "பேருந்து நிறுத்தம் 09048 நேரம்",
      "Kent Ridge MRT அருகிலுள்ள பேருந்துகள்",
    ],
  },
};
