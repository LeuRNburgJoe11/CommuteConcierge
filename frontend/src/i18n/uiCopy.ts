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
  endCall: string;
  checkingApis: string;
  mapTitle: string;
  mapSubtitle: string;
  crowdTitle: string;
  crowdAllSmooth: string;
  reportDelayBtn: string;
  closeBtn: string;
  submitBtn: string;
  confirmBtn: string;
  verifiedBy: string;
  commuterUnit: string;
  commutersUnit: string;
  expiresIn: string;
  transcriptTitle: string;
  prevTranscriptTitle: string;
  commuterLabel: string;
  assistantLabel: string;
  waitingInput: string;
  streamingReply: string;
  typePlaceholder: string;
  sendBtn: string;
  rerouteTitle: string;
  rerouteSubtitle: string;
  tapScenario: string;
  stepByStepBtn: string;
  liftHint: string;
  duration: string;
  walk: string;
  transfers: string;
  estTime: string;
  estFare: string;
  optionLabel: string;
  fastestLabel: string;
  stepLabel: string;
  walkLabel: string;
  boardLabel: string;
  atLabel: string;
  alightAtLabel: string;
  toLabel: string;
  stopLabel: string;
  checkBusEtas: string;
  noItineraries: string;
  busBoardTitle: string;
  busBoardSubtitle: string;
  samplePreview: string;
  nextBus: string;
  secondBus: string;
  noEst: string;
  seatsAvail: string;
  standing: string;
  limited: string;
  naLoad: string;
  arrivingNow: string;
  enterStopPlaceholder: string;
  checkBtn: string;
  readRoute: string;
  readBuses: string;
  tabMap: string;
  tabRoute: string;
  tabBuses: string;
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
    endCall: "End",
    checkingApis: "Checking LTA DataMall & OneMap",
    mapTitle: "Interactive Singapore MRT Map (LTA 2026)",
    mapSubtitle: "Tap 2 stations for A → B routing · Amber = ≤30m Delay · Red = Alert",
    crowdTitle: "Crowdsourced Delays (≤30m)",
    crowdAllSmooth: "All lines running smoothly (last 30m)",
    reportDelayBtn: "Report ≤30m Delay",
    closeBtn: "Close",
    submitBtn: "Submit",
    confirmBtn: "Confirm",
    verifiedBy: "Verified by",
    commuterUnit: "commuter",
    commutersUnit: "commuters",
    expiresIn: "Expires in",
    transcriptTitle: "Live Multilingual Transcript",
    prevTranscriptTitle: "Previous Session Transcript",
    commuterLabel: "Commuter",
    assistantLabel: "NaviGem@SG",
    waitingInput: "Speak into the mic or type a Singapore transit query below.",
    streamingReply: "Gemini Live response will stream here in real time.",
    typePlaceholder: "Type a route or bus stop...",
    sendBtn: "Send",
    rerouteTitle: "Recommended Reroute",
    rerouteSubtitle: "OneMap Public Transport Routing",
    tapScenario: "Tap a scenario to simulate instant rerouting:",
    stepByStepBtn: "Step-by-Step Guidance",
    liftHint: "Lift & barrier-free exit available at interchange",
    duration: "Duration",
    walk: "Walk",
    transfers: "Transfers",
    estTime: "Est. Time",
    estFare: "Est. Fare",
    optionLabel: "Option",
    fastestLabel: "Fastest",
    stepLabel: "Step",
    walkLabel: "Walk",
    boardLabel: "Board",
    atLabel: "at",
    alightAtLabel: "Alight at",
    toLabel: "to",
    stopLabel: "Stop",
    checkBusEtas: "Check Bus ETAs",
    noItineraries: "No itineraries found.",
    busBoardTitle: "Live Bus Arrival Board",
    busBoardSubtitle: "LTA DataMall v3 ETAs & Crowd Load",
    samplePreview: "SAMPLE PREVIEW",
    nextBus: "Next",
    secondBus: "2nd",
    noEst: "No Est.",
    seatsAvail: "Seats Avail",
    standing: "Standing",
    limited: "Limited",
    naLoad: "N/A",
    arrivingNow: "Arr",
    enterStopPlaceholder: "Enter stop code (09048) or name (OPP BLK 223)...",
    checkBtn: "Check",
    readRoute: "Read Route",
    readBuses: "Read Buses",
    tabMap: "MRT Map",
    tabRoute: "Reroute",
    tabBuses: "Bus ETAs",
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
    endCall: "结束",
    checkingApis: "正在查询 LTA DataMall 与 OneMap",
    mapTitle: "新加坡交互式地铁图 (LTA 2026)",
    mapSubtitle: "点击两个站点规划 A → B 路线 · 琥珀色 = ≤30分钟延误 · 红色 = 故障",
    crowdTitle: "乘客众包延误报告 (≤30分钟)",
    crowdAllSmooth: "过去30分钟全线运行顺畅",
    reportDelayBtn: "报告 ≤30分钟延误",
    closeBtn: "关闭",
    submitBtn: "提交",
    confirmBtn: "确认",
    verifiedBy: "已核实:",
    commuterUnit: "位乘客",
    commutersUnit: "位乘客",
    expiresIn: "剩余",
    transcriptTitle: "实时多语言对话记录",
    prevTranscriptTitle: "上次会话记录",
    commuterLabel: "乘客",
    assistantLabel: "NaviGem@SG",
    waitingInput: "请说话或在下方输入新加坡交通查询。",
    streamingReply: "Gemini 实时语音回复将显示在此处。",
    typePlaceholder: "输入路线或巴士站编号...",
    sendBtn: "发送",
    rerouteTitle: "推荐改道路线",
    rerouteSubtitle: "OneMap 公共交通实时规划",
    tapScenario: "点击下方场景立即模拟改道：",
    stepByStepBtn: "分步乘车指引",
    liftHint: "换乘站提供无障碍电梯与平缓出口",
    duration: "总时长",
    walk: "步行",
    transfers: "换乘",
    estTime: "预计时长",
    estFare: "预计车资",
    optionLabel: "方案",
    fastestLabel: "最快",
    stepLabel: "第",
    walkLabel: "步行",
    boardLabel: "乘坐",
    atLabel: "于",
    alightAtLabel: "下车点",
    toLabel: "前往",
    stopLabel: "巴士站",
    checkBusEtas: "查巴士到站",
    noItineraries: "未找到可用路线。",
    busBoardTitle: "实时巴士到站看板",
    busBoardSubtitle: "LTA DataMall v3 到站时间与载客量",
    samplePreview: "示例预览",
    nextBus: "下班车",
    secondBus: "随后",
    noEst: "暂无",
    seatsAvail: "有座位",
    standing: "可站立",
    limited: "较拥挤",
    naLoad: "未知",
    arrivingNow: "即将到站",
    enterStopPlaceholder: "输入巴士站号 (09048) 或站名...",
    checkBtn: "查询",
    readRoute: "朗读路线",
    readBuses: "朗读巴士",
    tabMap: "地铁图",
    tabRoute: "改道路线",
    tabBuses: "巴士到站",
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
    endCall: "Tamat",
    checkingApis: "Menyemak LTA DataMall & OneMap",
    mapTitle: "Peta MRT Singapura Interaktif (LTA 2026)",
    mapSubtitle: "Ketik 2 stesen untuk laluan A → B · Ambar = ≤30m · Merah = Gangguan",
    crowdTitle: "Laporan Kelewatan Komuniti (≤30m)",
    crowdAllSmooth: "Semua laluan lancar (30m terkini)",
    reportDelayBtn: "Lapor Kelewatan ≤30m",
    closeBtn: "Tutup",
    submitBtn: "Hantar",
    confirmBtn: "Sahkan",
    verifiedBy: "Disahkan oleh",
    commuterUnit: "penumpang",
    commutersUnit: "penumpang",
    expiresIn: "Tamat dalam",
    transcriptTitle: "Transkrip Pelbagai Bahasa Langsung",
    prevTranscriptTitle: "Transkrip Sesi Terdahulu",
    commuterLabel: "Penumpang",
    assistantLabel: "NaviGem@SG",
    waitingInput: "Bercakap atau taip pertanyaan transit Singapura di bawah.",
    streamingReply: "Jawapan Gemini Live akan dipaparkan di sini.",
    typePlaceholder: "Taip laluan atau kod hentian bas...",
    sendBtn: "Hantar",
    rerouteTitle: "Laluan Alternatif Disyorkan",
    rerouteSubtitle: "Perancangan Pengangkutan Awam OneMap",
    tapScenario: "Ketik senario untuk simulasi laluan segera:",
    stepByStepBtn: "Panduan Langkah demi Langkah",
    liftHint: "Lif & laluan tanpa halangan tersedia di stesen pertukaran",
    duration: "Tempoh",
    walk: "Jalan Kaki",
    transfers: "Pertukaran",
    estTime: "Anggaran Masa",
    estFare: "Anggaran Tambang",
    optionLabel: "Pilihan",
    fastestLabel: "Terpantas",
    stepLabel: "Langkah",
    walkLabel: "Jalan",
    boardLabel: "Naiki",
    atLabel: "di",
    alightAtLabel: "Turun di",
    toLabel: "ke",
    stopLabel: "Hentian",
    checkBusEtas: "Semak Masa Bas",
    noItineraries: "Tiada laluan ditemui.",
    busBoardTitle: "Papan Ketibaan Bas Langsung",
    busBoardSubtitle: "Masa Ketibaan & Muatan LTA DataMall v3",
    samplePreview: "PRATONTON CONTOH",
    nextBus: "Berikutnya",
    secondBus: "Ke-2",
    noEst: "Tiada",
    seatsAvail: "Tempat Duduk",
    standing: "Ruang Berdiri",
    limited: "Sesak",
    naLoad: "T/B",
    arrivingNow: "Tiba",
    enterStopPlaceholder: "Masukkan kod hentian (09048) atau nama...",
    checkBtn: "Semak",
    readRoute: "Baca Laluan",
    readBuses: "Baca Bas",
    tabMap: "Peta MRT",
    tabRoute: "Laluan",
    tabBuses: "Bas Langsung",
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
    endCall: "முடி",
    checkingApis: "LTA DataMall & OneMap சரிபார்க்கிறது",
    mapTitle: "சிங்கப்பூர் MRT வரைபடம் (LTA 2026)",
    mapSubtitle: "A → B வழிக்கு 2 நிலையங்களைத் தட்டவும்",
    crowdTitle: "பயனர் தாமத அறிக்கைகள் (≤30 நிமி)",
    crowdAllSmooth: "அனைத்து ரயில்களும் சீராக உள்ளன",
    reportDelayBtn: "≤30 நிமி தாமதம் புகார்",
    closeBtn: "மூடு",
    submitBtn: "சமர்ப்பி",
    confirmBtn: "உறுதிப்படுத்து",
    verifiedBy: "உறுதி செய்தோர்:",
    commuterUnit: "பயணி",
    commutersUnit: "பயணிகள்",
    expiresIn: "முடியும் நேரம்",
    transcriptTitle: "நேரலை பன்மொழி உரையாடல்",
    prevTranscriptTitle: "முந்தைய அமர்வு",
    commuterLabel: "பயணி",
    assistantLabel: "NaviGem@SG",
    waitingInput: "மைக்கில் பேசவும் அல்லது கீழே தட்டச்சு செய்யவும்.",
    streamingReply: "Gemini பதில் இங்கே நேரலையில் தோன்றும்.",
    typePlaceholder: "வழி அல்லது பேருந்து நிறுத்தத்தை உள்ளிடவும்...",
    sendBtn: "அனுப்பு",
    rerouteTitle: "பரிந்துரைக்கப்பட்ட மாற்று வழி",
    rerouteSubtitle: "OneMap பொதுப் போக்குவரத்து வழித்தடம்",
    tapScenario: "உடனடி மாற்று வழிக்கு ஒன்றைத் தட்டவும்:",
    stepByStepBtn: "படிப்படியான வழிகாட்டி",
    liftHint: "மாற்று நிலையத்தில் லிஃப்ட் வசதி உள்ளது",
    duration: "நேரம்",
    walk: "நடை",
    transfers: "மாற்றம்",
    estTime: "மதிப்பீட்டு நேரம்",
    estFare: "கட்டணம்",
    optionLabel: "விருப்பம்",
    fastestLabel: "வேகமானது",
    stepLabel: "படி",
    walkLabel: "நடக்கவும்",
    boardLabel: "ஏறவும்",
    atLabel: "இடம்",
    alightAtLabel: "இறங்கும் இடம்",
    toLabel: "செல்ல",
    stopLabel: "நிறுத்தம்",
    checkBusEtas: "பேருந்து நேரம்",
    noItineraries: "வழிகள் கிடைக்கவில்லை.",
    busBoardTitle: "நேரலை பேருந்து வருகை பலகை",
    busBoardSubtitle: "LTA DataMall v3 நேரம் & கூட்ட அளவு",
    samplePreview: "மாதிரி காட்சி",
    nextBus: "அடுத்தது",
    secondBus: "2-வது",
    noEst: "இல்லை",
    seatsAvail: "இருக்கை உண்டு",
    standing: "நின்று செல்லலாம்",
    limited: "கூட்டம் அதிகம்",
    naLoad: "தெரியாது",
    arrivingNow: "வருகிறது",
    enterStopPlaceholder: "நிறுத்த எண் (09048) அல்லது பெயர்...",
    checkBtn: "பார்",
    readRoute: "வழியைப் படி",
    readBuses: "பேருந்தைப் படி",
    tabMap: "MRT வரைபடம்",
    tabRoute: "மாற்று வழி",
    tabBuses: "பேருந்துகள்",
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
