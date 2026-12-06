// The iPhone home-screen widget (v6, 2026-12-02, Marek's spec after Duolingo's and SideMe's widgets): a brain, the readiness
// number and one short line on a gradient, Penny in one of five poses, and a tap opens the next review. Only in the app
// (Capacitor); in the browser every call here does nothing. The native side is KvizooWidgetPlugin in kvizoo-ios, reached as
// window.Capacitor.Plugins.KvizooWidget (no bundler). The app hands over raw lesson data, not a finished face:
// the widget recomputes readiness and the state itself, so Penny changes on days the app stays closed.
// Rules: kvizoo-ios/ios/App/Shared/KvizooWidgetData.swift; tiles: design/render-widget.mjs.
import { store, today } from "./util.js";
import { t, lang, days as daysTxt } from "./i18n.js";

const W = () => globalThis.Capacitor?.isNativePlatform?.() ? globalThis.Capacitor?.Plugins?.KvizooWidget : null;

// Widget-only words, short on purpose (a 170 pt square). "setDate" comes from the app's own strings.
const WORDS = {
  en: ["Next test?", "Exam today", "Open Kvizoo"], cs: ["Další test?", "Test je dnes", "Otevři Kvizoo"],
  sk: ["Ďalší test?", "Test je dnes", "Otvor Kvizoo"], de: ["Nächste Prüfung?", "Prüfung heute", "Kvizoo öffnen"],
  es: ["¿Próximo examen?", "Examen hoy", "Abre Kvizoo"], fr: ["Prochain examen ?", "Examen aujourd'hui", "Ouvre Kvizoo"],
  it: ["Prossimo esame?", "Esame oggi", "Apri Kvizoo"], pl: ["Następny test?", "Test dzisiaj", "Otwórz Kvizoo"],
  pt: ["Próxima prova?", "Prova hoje", "Abra o Kvizoo"], ru: ["Следующий тест?", "Тест сегодня", "Открой Kvizoo"],
  uk: ["Наступний тест?", "Тест сьогодні", "Відкрий Kvizoo"], tr: ["Sıradaki sınav?", "Sınav bugün", "Kvizoo'yu aç"],
  ar: ["الاختبار القادم؟", "الاختبار اليوم", "افتح Kvizoo"], hi: ["अगली परीक्षा?", "परीक्षा आज है", "Kvizoo खोलें"],
  bn: ["পরের পরীক্ষা?", "আজ পরীক্ষা", "Kvizoo খুলুন"], id: ["Ujian berikutnya?", "Ujian hari ini", "Buka Kvizoo"],
  ja: ["次のテストは？", "今日がテスト", "Kvizooを開く"], ko: ["다음 시험은?", "오늘 시험", "Kvizoo 열기"],
  vi: ["Bài thi tiếp theo?", "Hôm nay thi", "Mở Kvizoo"], zh: ["下一场考试？", "今天考试", "打开 Kvizoo"],
};


// The line under the number (v6, 2026-12-02): states starting (0-39), building (40-69), almost (70-84), ready (85-100) and
// fading (nothing practised today or yesterday; overrides the rest), and with nothing practised today evening (18:00+)
// and late (21:00+), which override everything (Duolingo's escalation toward midnight). The widget rotates tile and line every 4 hours, like
// Duolingo's. en, cs and sk have 5-6 lines per state in Penny's own voice (hamster cheeks, the wheel, a brain that loads
// and leaks); the other languages have 1-2 for now. One line on a 170 pt tile, so short; the widget shrinks a long one.
const MOODS = ["starting", "building", "almost", "ready", "fading", "evening", "late", "done", "milestone", "grey", "frozen", "bones"];
const SAY = {
  en: [["Warming up", "Ready to learn?", "Brain's still loading…", "Start building!", "Feed me facts!", "Wheel's not spinning…"], ["Keep going!", "Building up", "Wheel's spinning!", "Cheeks half full!", "One more round?", "Getting there!"], ["Almost ready!", "So close!", "Cheeks full of facts!", "One last push!", "Big brain energy"], ["Exam-ready!", "Bring on the test!", "Big brain mode", "You've got this!", "Ace it!"], ["Memory fading…", "Facts leaking out!", "Penny misses you…", "Quick review?", "Don't let it fade!", "Your notes are lonely"], ["Study time?", "Penny's waiting…", "Wheel's getting cold…", "Just 5 minutes?", "Still time today!"], ["Last call today!", "Penny can't sleep…", "Before bed: 1 lesson?", "It's late… quick one?", "Don't skip today!"], ["See you tomorrow!", "Nailed today!", "Miss me yet?", "Brain fed. Wheel off.", "Day done!"], ["Brain on fire!", "Level up!", "Unstoppable!", "New level unlocked!"], ["Day {n} without you", "{n} days of silence…", "Penny's gone grey…", "{n} days since your last lesson", "Colour me back in?"], ["It's so cold…", "Day {n}. Brrr…", "Frozen solid…", "Thaw me with a lesson!", "Unfreeze your brain!"], ["Day {n}… *wheezing*", "Not getting younger…", "Penny's just bones now", "Remember me?", "{n} days. Still here."]],
  cs: [["Rozehříváme se", "Jdeme se učit?", "Mozek se načítá…", "Pojď na to!", "Nakrm mě fakty!", "Kolečko stojí…"], ["Jen tak dál!", "Jde ti to", "Kolečko se točí!", "Lícka napůl plná!", "Ještě jedno kolo?", "Už to bude!"], ["Skoro to máš!", "Už jen kousek!", "Lícka plná faktů!", "Poslední zátah!", "Mozek jede naplno"], ["Na test to máš!", "Sem s testem!", "Mozek v top formě", "Zvládneš to!", "Dej to!"], ["Paměť slábne…", "Fakta utíkají!", "Penny se stýská…", "Rychlé opakování?", "Nenech to vyprchat!", "Poznámky se nudí"], ["Čas na učení?", "Penny čeká…", "Kolečko stydne…", "Jen 5 minut?", "Dnes je ještě čas!"], ["Poslední šance dnes!", "Penny nemůže spát…", "Před spaním 1 lekci?", "Je pozdě… rychlovku?", "Dnes to nevynech!"], ["Zítra zas!", "Dnešek máš!", "Už ti chybím?", "Mozek nakrmen.", "Hotovo na dnes!"], ["Mozek v plamenech!", "Nový level!", "Nezastavitelná!", "Level odemčen!"], ["{n}. den bez lekce", "{n} dní ticha…", "Penny zešedla…", "{n} dní od poslední lekce", "Vrátíš mi barvy?"], ["Je mi zima…", "Den {n}. Brrr…", "Zmrzlá na kost…", "Rozmraz mě lekcí!", "Rozmraz si mozek!"], ["Den {n}… *chrčí*", "Nemládnu…", "Z Penny jsou kosti", "Pamatuješ si mě?", "{n} dní. Pořád čekám."]],
  sk: [["Rozohrievame sa", "Ideme sa učiť?", "Mozog sa načítava…", "Poď na to!", "Nakŕm ma faktami!", "Koliesko stojí…"], ["Len tak ďalej!", "Ide ti to", "Koliesko sa točí!", "Líčka napoly plné!", "Ešte jedno kolo?", "Už to bude!"], ["Skoro to máš!", "Už len kúsok!", "Líčka plné faktov!", "Posledný záber!", "Mozog ide naplno"], ["Na test to máš!", "Sem s testom!", "Mozog v top forme", "Zvládneš to!", "Daj to!"], ["Pamäť slabne…", "Fakty utekajú!", "Penny sa cnie…", "Rýchle opakovanie?", "Nenechaj to vyprchať!", "Poznámky sa nudia"], ["Čas na učenie?", "Penny čaká…", "Koliesko chladne…", "Len 5 minút?", "Dnes je ešte čas!"], ["Posledná šanca dnes!", "Penny nemôže spať…", "Pred spaním 1 lekciu?", "Je neskoro… rýchlovku?", "Dnes to nevynechaj!"], ["Zajtra zas!", "Dnešok máš!", "Už ti chýbam?", "Mozog nakŕmený.", "Hotovo na dnes!"], ["Mozog v plameňoch!", "Nový level!", "Nezastaviteľná!", "Level odomknutý!"], ["{n}. deň bez lekcie", "{n} dní ticha…", "Penny zošedla…", "{n} dní od poslednej lekcie", "Vrátiš mi farby?"], ["Je mi zima…", "Deň {n}. Brrr…", "Zamrznutá na kosť…", "Rozmraz ma lekciou!", "Rozmraz si mozog!"], ["Deň {n}… *chrčí*", "Nemladnem…", "Z Penny sú kosti", "Pamätáš si ma?", "{n} dní. Stále čakám."]],
  de: [["Warm werden", "Leg los!"], ["Es wird", "Weiter so!"], ["Fast bereit!"], ["Prüfungsbereit!"], ["Wissen verblasst…", "Kurz wiederholen?"], ["Lernzeit?", "Penny wartet…"], ["Letzte Chance heute!"], ["Bis morgen!"], ["Level up!"], ["{n} Tage ohne dich"], ["So kalt…"], ["Tag {n}… *keuch*"]],
  es: [["Calentando", "¡Empieza ya!"], ["Vas cogiendo ritmo", "¡Sigue así!"], ["¡Casi listo!"], ["¡Listo para el examen!"], ["La memoria se apaga…", "¿Repaso rápido?"], ["¿Hora de estudiar?", "Penny te espera…"], ["¡Última oportunidad hoy!"], ["¡Hasta mañana!"], ["¡Subiste de nivel!"], ["{n} días sin ti"], ["Qué frío…"], ["Día {n}… *jadeo*"]],
  fr: [["Échauffement", "Lance-toi !"], ["Ça monte", "Continue !"], ["Presque prêt !"], ["Prêt pour l'exam !"], ["Ça s'efface…", "Petite révision ?"], ["L'heure de réviser ?", "Penny t'attend…"], ["Dernière chance aujourd'hui !"], ["À demain !"], ["Niveau supérieur !"], ["{n} jours sans toi"], ["Qu'il fait froid…"], ["Jour {n}… *souffle*"]],
  it: [["Riscaldamento", "Inizia ora!"], ["Stai crescendo", "Continua così!"], ["Quasi pronto!"], ["Pronto per l'esame!"], ["La memoria sbiadisce…", "Ripasso veloce?"], ["Ora di studiare?", "Penny ti aspetta…"], ["Ultima occasione oggi!"], ["A domani!"], ["Livello su!"], ["{n} giorni senza te"], ["Che freddo…"], ["Giorno {n}… *ansima*"]],
  pl: [["Rozgrzewka", "Zaczynaj!"], ["Idzie ci", "Tak trzymaj!"], ["Prawie gotowe!"], ["Gotowe na test!"], ["Pamięć słabnie…", "Szybka powtórka?"], ["Czas na naukę?", "Penny czeka…"], ["Ostatnia szansa dziś!"], ["Do jutra!"], ["Nowy poziom!"], ["{n} dni bez ciebie"], ["Ale zimno…"], ["Dzień {n}… *sapie*"]],
  pt: [["Aquecendo", "Bora começar!"], ["Pegando ritmo", "Continue assim!"], ["Quase pronto!"], ["Pronto pra prova!"], ["Memória sumindo…", "Revisão rápida?"], ["Hora de estudar?", "Penny está esperando…"], ["Última chance hoje!"], ["Até amanhã!"], ["Subiu de nível!"], ["{n} dias sem você"], ["Que frio…"], ["Dia {n}… *ofegante*"]],
  ru: [["Разминка", "Начинай!"], ["Набираем темп", "Так держать!"], ["Почти готово!"], ["Готов к тесту!"], ["Память тускнеет…", "Быстрый повтор?"], ["Время учиться?", "Penny ждёт…"], ["Последний шанс сегодня!"], ["До завтра!"], ["Новый уровень!"], ["{n} дн. без тебя"], ["Как холодно…"], ["День {n}… *хрип*"]],
  uk: [["Розминка", "Починай!"], ["Набираємо темп", "Так тримати!"], ["Майже готово!"], ["Готовий до тесту!"], ["Пам'ять згасає…", "Швидке повторення?"], ["Час вчитися?", "Penny чекає…"], ["Останній шанс сьогодні!"], ["До завтра!"], ["Новий рівень!"], ["{n} дн. без тебе"], ["Як холодно…"], ["День {n}… *хрип*"]],
  tr: [["Isınıyoruz", "Hadi başla!"], ["Gelişiyorsun", "Böyle devam!"], ["Neredeyse hazır!"], ["Sınava hazır!"], ["Hafıza siliniyor…", "Hızlı tekrar?"], ["Ders zamanı?", "Penny bekliyor…"], ["Bugün son şans!"], ["Yarın görüşürüz!"], ["Seviye atladın!"], ["Sensiz {n} gün"], ["Çok soğuk…"], ["Gün {n}… *hırıltı*"]],
  ar: [["إحماء", "ابدأ الآن!"], ["في تقدّم", "استمر!"], ["جاهز تقريبًا!"], ["جاهز للاختبار!"], ["الذاكرة تتلاشى…", "مراجعة سريعة؟"], ["وقت المذاكرة؟", "Penny تنتظرك…"], ["آخر فرصة اليوم!"], ["أراك غدًا!"], ["مستوى جديد!"], ["{n} أيام بدونك"], ["الجو بارد جدًا…"], ["اليوم {n}… *لهاث*"]],
  hi: [["शुरुआत हो रही है", "शुरू करो!"], ["आगे बढ़ रहे हो", "ऐसे ही चलो!"], ["लगभग तैयार!"], ["परीक्षा के लिए तैयार!"], ["याद धुंधली हो रही…", "जल्दी दोहराएँ?"], ["पढ़ाई का समय?", "Penny इंतज़ार कर रही है…"], ["आज का आखिरी मौका!"], ["कल मिलते हैं!"], ["नया लेवल!"], ["तुम्हारे बिना {n} दिन"], ["बहुत ठंड है…"], ["दिन {n}… *हाँफते हुए*"]],
  bn: [["শুরু হচ্ছে", "শুরু করো!"], ["এগোচ্ছ", "এভাবেই চালাও!"], ["প্রায় তৈরি!"], ["পরীক্ষার জন্য তৈরি!"], ["স্মৃতি ঝাপসা হচ্ছে…", "ঝটপট রিভিশন?"], ["পড়ার সময়?", "Penny অপেক্ষা করছে…"], ["আজকের শেষ সুযোগ!"], ["কাল দেখা হবে!"], ["নতুন লেভেল!"], ["তোমাকে ছাড়া {n} দিন"], ["খুব ঠান্ডা…"], ["দিন {n}… *হাঁপাচ্ছি*"]],
  id: [["Pemanasan", "Ayo mulai!"], ["Makin naik", "Lanjutkan!"], ["Hampir siap!"], ["Siap ujian!"], ["Ingatan memudar…", "Ulang cepat?"], ["Waktunya belajar?", "Penny menunggu…"], ["Kesempatan terakhir hari ini!"], ["Sampai besok!"], ["Naik level!"], ["{n} hari tanpamu"], ["Dingin sekali…"], ["Hari ke-{n}… *terengah*"]],
  ja: [["ウォームアップ中", "始めよう！"], ["いい感じ", "その調子！"], ["あと少し！"], ["テスト準備OK！"], ["記憶が薄れてる…", "さっと復習？"], ["勉強の時間？", "Pennyが待ってるよ…"], ["今日のラストチャンス！"], ["また明日！"], ["レベルアップ！"], ["{n}日間ひとりぼっち"], ["さむい…"], ["{n}日目… ゼェゼェ"]],
  ko: [["몸풀기 중", "시작해 볼까!"], ["쌓이는 중", "계속 가자!"], ["거의 준비 완료!"], ["시험 준비 완료!"], ["기억이 흐려져요…", "빠르게 복습?"], ["공부할 시간?", "Penny가 기다려요…"], ["오늘의 마지막 기회!"], ["내일 또 봐요!"], ["레벨 업!"], ["{n}일째 혼자예요"], ["너무 추워요…"], ["{n}일째… 헉헉"]],
  vi: [["Khởi động", "Bắt đầu nào!"], ["Đang tiến bộ", "Cứ thế nhé!"], ["Gần sẵn sàng!"], ["Sẵn sàng thi!"], ["Trí nhớ mờ dần…", "Ôn nhanh nhé?"], ["Đến giờ học?", "Penny đang chờ…"], ["Cơ hội cuối hôm nay!"], ["Hẹn mai nhé!"], ["Lên cấp!"], ["{n} ngày vắng bạn"], ["Lạnh quá…"], ["Ngày {n}… *thở dốc*"]],
  zh: [["热身中", "开始吧！"], ["稳步提升", "继续加油！"], ["快准备好了！"], ["考试准备就绪！"], ["记忆在消退…", "快速复习？"], ["该学习了？", "Penny 在等你…"], ["今天最后的机会！"], ["明天见！"], ["升级啦！"], ["{n}天没见你了"], ["好冷啊…"], ["第{n}天…*喘气*"]],
};

/** After a course loads, after every round and after the exam date changes. */
export function widgetSync({ slug, title, examDate, lessons, firstDay }) {
  const w = W(); if (!w || !slug) return;
  const k = "widget.seen." + slug;
  let seen = store.get(k, null);
  if (!seen) { seen = today(); store.set(k, seen); }
  const start = firstDay && firstDay < seen ? firstDay : seen;
  let left = 0;
  if (examDate) { const [y, m, d] = examDate.split("-").map(Number); left = Math.round((Date.UTC(y, m - 1, d) - Date.parse(today() + "T00:00Z")) / 864e5); }
  const n = Math.min(400, Math.max(1, left));
  const days = Array.from({ length: n + 1 }, (_, i) => `${daysTxt(i)} ${t("toExam")}`);
  const [nextTest, examToday, open] = WORDS[lang()] || WORDS.en;
  const txt = { nextTest, examToday, open, setDate: t("setDate") };
  // say.<state> is the first line, say.<state>.1, .2 ... the others (the widget rotates through them).
  (SAY[lang()] || SAY.en).forEach((lines, i) => lines.forEach((line, j) => { txt["say." + MOODS[i] + (j ? "." + j : "")] = line; }));
  // Milestone (Duolingo's streak-milestone meteor, our spin): readiness reached a higher band than ever before, so the
  // widget shows Penny falling through the atmosphere in shades for the rest of that day. {n} in a line = days away.
  const now = Date.now(), r = lessons.length ? Math.round(lessons.reduce((a, [p, last, half = 7]) => a + p * (last ? Math.pow(.5, Math.max(0, now - last) / (half * 864e5)) : 0), 0) / lessons.length * 100) : 0;
  const band = r >= 85 ? 3 : r >= 70 ? 2 : r >= 40 ? 1 : 0, bk = "widget.band." + slug, prev = store.get(bk, null);
  const mile = prev && band > prev.b ? today() : prev?.mile || "";
  store.set(bk, { b: Math.max(band, prev?.b ?? band), mile });
  w.set({ slug, title: title || "", examDate: examDate || "", start, lessons, days, txt, mile }).catch(() => {});
}

/** Sign-out: the widget goes back to "Open Kvizoo". */
export const widgetClear = () => { W()?.clear().catch(() => {}); };

/** A tap on the widget opened the app. "study" (v6, the whole tile) opens the next recommended review or lesson;
 *  "date" is the v5 "Next test?" widget, still on phones until the new build is installed. */
export function widgetOnOpen(openDate, openStudy) {
  const w = W(); if (!w) return;
  let last = 0; // the tap can arrive both as the event and from takeLaunch; act once
  const go = a => {
    if ((a !== "date" && a !== "study") || Date.now() - last < 3000) return;
    last = Date.now();
    (a === "study" ? openStudy : openDate)?.();
  };
  w.addListener("open", e => go(e?.action)).catch?.(() => {});
  w.takeLaunch().then(r => go(r?.action)).catch(() => {});
}
