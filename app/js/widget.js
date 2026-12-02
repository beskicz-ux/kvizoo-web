// The iPhone home-screen widget (2026-12-02): readiness % and Penny's face. Only in the app (Capacitor);
// in the browser every call here does nothing. The native side is KvizooWidgetPlugin in kvizoo-ios, reached as
// window.Capacitor.Plugins.KvizooWidget (no bundler). The app hands over raw lesson data, not a finished face:
// the widget recomputes readiness and Penny's mood itself, so she changes on days the app stays closed.
// Rules: kvizoo-ios/ios/App/Shared/KvizooWidgetData.swift; design: penny-courses/design/penny-widget.html.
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


// Penny's lines on the widget (v4, 2026-12-02): 2-3 per face, the widget shows one a day so she doesn't repeat herself.
// Faces: gold, thrilled, proud, on track, unsure, worried, grumpy, mad, late (after 18:00, no lesson today), exam day.
// Centred under the number on a 170 pt tile: at most ~22 characters so it fits two lines.
const MOODS = ["gold", "thrilled", "proud", "content", "unsure", "worried", "grumpy", "mad", "late", "exam"];
const SAY = {
  en: [["Ready. Totally.", "Exam? Bring it.", "Nailed it."], ["Way ahead!", "Look at you go!", "On fire today!"], ["Nice work!", "Keep it up!", "Proud of you!"], ["Right on track", "Steady wins.", "Got 3 minutes?"], ["Quick round?", "Hello? Lesson?", "Miss me?"], ["We're slipping…", "Please study!", "I'm nervous…"], ["Where were you?", "Seriously?", "Study. Please."], ["Study. Now.", "Last warning.", "I'm not happy."], ["It's late!", "Last chance today!", "One round before bed?"], ["Exam today. Go!", "You've got this!"]],
  cs: [["Připraven. Fakt.", "Test? Sem s ním.", "Máš to v kapse."], ["Jsi napřed!", "To je jízda!", "Dneska jsi v ráži!"], ["Dobrá práce!", "Jen tak dál!", "Jsem na tebe pyšná!"], ["Jedeš podle plánu", "Pomalu, ale jistě.", "Máš 3 minutky?"], ["Rychlé kolo?", "Haló? Lekce?", "Chybím ti?"], ["Ujíždí nám to…", "Prosím, uč se!", "Jsem nervózní…"], ["Kde jsi byl?", "Vážně?", "Uč se. Prosím."], ["Uč se. Hned.", "Poslední varování.", "Nejsem nadšená."], ["Už je pozdě!", "Dnešní poslední šance!", "Jedno kolo před spaním?"], ["Dnes test. Do toho!", "Zvládneš to!"]],
  sk: [["Pripravený. Fakt.", "Test? Sem s ním.", "Máš to v malíčku."], ["Si napred!", "To je jazda!", "Dnes si v ráži!"], ["Dobrá práca!", "Len tak ďalej!", "Som na teba hrdá!"], ["Ideš podľa plánu", "Pomaly, ale isto.", "Máš 3 minútky?"], ["Rýchle kolo?", "Haló? Lekcia?", "Chýbam ti?"], ["Ujíde nám to…", "Prosím, uč sa!", "Som nervózna…"], ["Kde si bol?", "Vážne?", "Uč sa. Prosím."], ["Uč sa. Hneď.", "Posledné varovanie.", "Nie som nadšená."], ["Už je neskoro!", "Dnešná posledná šanca!", "Jedno kolo pred spaním?"], ["Dnes test. Do toho!", "Zvládneš to!"]],
  de: [["Bereit. Total.", "Prüfung? Her damit.", "Sitzt."], ["Weit vorne!", "Wow, du rockst!", "Heute läuft's!"], ["Gut gemacht!", "Weiter so!", "Stolz auf dich!"], ["Voll im Plan", "Stetig gewinnt.", "Hast du 3 Minuten?"], ["Kurze Runde?", "Hallo? Lektion?", "Vermisst du mich?"], ["Wir rutschen ab…", "Bitte lernen!", "Ich bin nervös…"], ["Wo warst du?", "Im Ernst?", "Lernen. Bitte."], ["Lernen. Jetzt.", "Letzte Warnung.", "Ich bin sauer."], ["Es ist spät!", "Letzte Chance heute!", "Eine Runde vorm Schlafen?"], ["Heute Prüfung. Los!", "Du schaffst das!"]],
  es: [["Listo. Del todo.", "¿Examen? Que venga.", "Lo tienes."], ["¡Vas adelantado!", "¡Mírate!", "¡Hoy estás que ardes!"], ["¡Buen trabajo!", "¡Sigue así!", "¡Qué orgullo!"], ["Vas bien", "Paso a paso.", "¿Tienes 3 minutos?"], ["¿Una ronda?", "¿Hola? ¿Lección?", "¿Me extrañas?"], ["Nos quedamos atrás…", "¡Estudia, porfa!", "Estoy nerviosa…"], ["¿Dónde estabas?", "¿En serio?", "Estudia. Por favor."], ["Estudia. Ya.", "Último aviso.", "No estoy contenta."], ["¡Ya es tarde!", "¡Última oportunidad hoy!", "¿Una ronda y a dormir?"], ["Examen hoy. ¡Vamos!", "¡Tú puedes!"]],
  fr: [["Prêt. Carrément.", "L'examen ? Même pas peur.", "Dans la poche."], ["En avance !", "Quelle forme !", "En feu aujourd'hui !"], ["Bien joué !", "Continue comme ça !", "Fière de toi !"], ["Pile dans les temps", "Doucement mais sûrement.", "T'as 3 minutes ?"], ["Une petite série ?", "Allô ? Une leçon ?", "Je te manque ?"], ["On décroche…", "Révise, stp !", "Je stresse…"], ["T'étais où ?", "Sérieux ?", "Révise. Stp."], ["Révise. Maintenant.", "Dernier avertissement.", "Je ne suis pas contente."], ["Il est tard !", "Dernière chance du jour !", "Une série avant dodo ?"], ["Examen. C'est parti !", "Tu vas assurer !"]],
  it: [["Pronto. Davvero.", "Esame? Fatti sotto.", "In tasca."], ["Sei avanti!", "Guardati!", "Oggi sei on fire!"], ["Ottimo lavoro!", "Continua così!", "Fiera di te!"], ["In linea", "Piano ma sicuro.", "Hai 3 minuti?"], ["Un giro veloce?", "Ehi? Lezione?", "Ti manco?"], ["Stiamo calando…", "Studia, dai!", "Sono in ansia…"], ["Dov'eri?", "Sul serio?", "Studia. Per favore."], ["Studia. Ora.", "Ultimo avviso.", "Non sono contenta."], ["È tardi!", "Ultima occasione oggi!", "Un giro prima di dormire?"], ["Esame oggi. Vai!", "Ce la fai!"]],
  pl: [["Gotowy. Serio.", "Test? Dawaj.", "Masz to."], ["Jesteś do przodu!", "Ale tempo!", "Dziś płoniesz!"], ["Dobra robota!", "Tak trzymaj!", "Jestem dumna!"], ["Zgodnie z planem", "Powoli, ale pewnie.", "Masz 3 minuty?"], ["Szybka runda?", "Halo? Lekcja?", "Tęsknisz?"], ["Zostajemy w tyle…", "Ucz się, proszę!", "Denerwuję się…"], ["Gdzie byłeś?", "Serio?", "Ucz się. Proszę."], ["Ucz się. Już.", "Ostatnie ostrzeżenie.", "Nie jestem zadowolona."], ["Już późno!", "Ostatnia szansa dziś!", "Runda przed snem?"], ["Test dziś. Dasz radę!", "Poradzisz sobie!"]],
  pt: [["Pronto. De vez.", "Prova? Manda vir.", "Tá no papo."], ["Bem adiantado!", "Olha você!", "Arrasando hoje!"], ["Bom trabalho!", "Continue assim!", "Orgulho de você!"], ["No ritmo certo", "Devagar e sempre.", "Tem 3 minutos?"], ["Uma rodada?", "Oi? Lição?", "Sentiu saudade?"], ["Ficando para trás…", "Estuda, por favor!", "Tô nervosa…"], ["Cadê você?", "Sério?", "Estude. Por favor."], ["Estude. Agora.", "Último aviso.", "Não tô feliz."], ["Já é tarde!", "Última chance hoje!", "Uma rodada e cama?"], ["Prova hoje. Vai!", "Você consegue!"]],
  ru: [["Готов. Точно.", "Тест? Давай.", "В кармане."], ["Ты впереди!", "Вот это темп!", "Сегодня ты в ударе!"], ["Отлично!", "Так держать!", "Горжусь тобой!"], ["Всё по плану", "Шаг за шагом.", "Есть 3 минуты?"], ["Быстрый раунд?", "Алло? Урок?", "Скучаешь?"], ["Отстаём…", "Позанимайся, а?", "Я волнуюсь…"], ["Где ты был?", "Серьёзно?", "Учись. Пожалуйста."], ["Учись. Сейчас.", "Последнее предупреждение.", "Я недовольна."], ["Уже поздно!", "Последний шанс сегодня!", "Раунд перед сном?"], ["Тест сегодня. Вперёд!", "Ты справишься!"]],
  uk: [["Готовий. Точно.", "Тест? Давай.", "У кишені."], ["Ти попереду!", "Оце темп!", "Сьогодні ти в ударі!"], ["Чудово!", "Так тримати!", "Пишаюся тобою!"], ["Усе за планом", "Крок за кроком.", "Є 3 хвилини?"], ["Швидкий раунд?", "Алло? Урок?", "Сумуєш?"], ["Відстаємо…", "Позаймайся, будь ласка!", "Я хвилююся…"], ["Де ти був?", "Серйозно?", "Вчися. Будь ласка."], ["Вчися. Зараз.", "Останнє попередження.", "Я невдоволена."], ["Уже пізно!", "Остання нагода сьогодні!", "Раунд перед сном?"], ["Тест сьогодні. Вперед!", "Ти впораєшся!"]],
  tr: [["Hazırsın. Tamamen.", "Sınav mı? Gelsin.", "Cebinde."], ["Çok öndesin!", "Şuna bak!", "Bugün coştun!"], ["Harika iş!", "Böyle devam!", "Seninle gurur duyuyorum!"], ["Tam planında", "Yavaş ama emin.", "3 dakikan var mı?"], ["Kısa bir tur?", "Alo? Ders?", "Beni özledin mi?"], ["Geride kalıyoruz…", "Lütfen çalış!", "Gerginim…"], ["Neredeydin?", "Ciddi misin?", "Çalış. Lütfen."], ["Çalış. Hemen.", "Son uyarı.", "Hiç memnun değilim."], ["Saat geç oldu!", "Bugün son şans!", "Uyumadan bir tur?"], ["Sınav bugün. Hadi!", "Yaparsın!"]],
  ar: [["جاهز. تمامًا.", "الاختبار؟ هاتِه.", "في الجيب."], ["متقدّم جدًا!", "انظر إليك!", "أنت مشتعل اليوم!"], ["عمل رائع!", "استمر هكذا!", "فخورة بك!"], ["على المسار", "خطوة بخطوة.", "معك 3 دقائق؟"], ["جولة سريعة؟", "مرحبًا؟ درس؟", "اشتقت لي؟"], ["بدأنا نتأخر…", "ذاكر من فضلك!", "أنا قلقة…"], ["أين كنت؟", "بجد؟", "ذاكر. من فضلك."], ["ذاكر. الآن.", "إنذار أخير.", "لست سعيدة."], ["الوقت متأخر!", "آخر فرصة اليوم!", "جولة قبل النوم؟"], ["الاختبار اليوم. انطلق!", "تستطيع فعلها!"]],
  hi: [["तैयार। पूरी तरह।", "परीक्षा? आने दो।", "पक्का है।"], ["बहुत आगे हो!", "वाह, क्या बात!", "आज तो कमाल!"], ["बढ़िया काम!", "ऐसे ही चलो!", "तुम पर गर्व है!"], ["सही रफ़्तार पर", "धीरे-धीरे, पक्का।", "3 मिनट हैं?"], ["एक छोटा राउंड?", "हैलो? पाठ?", "मेरी याद आई?"], ["हम पिछड़ रहे हैं…", "प्लीज़ पढ़ो!", "मुझे घबराहट है…"], ["कहाँ थे?", "सच में?", "पढ़ो। प्लीज़।"], ["पढ़ो। अभी।", "आख़िरी चेतावनी।", "मैं ख़ुश नहीं हूँ।"], ["देर हो गई!", "आज का आख़िरी मौका!", "सोने से पहले एक राउंड?"], ["आज परीक्षा। चलो!", "तुम कर लोगे!"]],
  bn: [["প্রস্তুত। পুরোপুরি।", "পরীক্ষা? আসুক।", "হাতের মুঠোয়।"], ["অনেক এগিয়ে!", "দেখো তো!", "আজ তুমি দুর্দান্ত!"], ["দারুণ কাজ!", "এভাবেই চালাও!", "তোমায় নিয়ে গর্বিত!"], ["ঠিক পথে আছ", "ধীরে ধীরে, নিশ্চিতে।", "৩ মিনিট আছে?"], ["ছোট্ট একটা রাউন্ড?", "হ্যালো? পাঠ?", "আমায় মনে পড়ে?"], ["পিছিয়ে পড়ছি…", "প্লিজ পড়ো!", "আমার ভয় করছে…"], ["কোথায় ছিলে?", "সত্যি?", "পড়ো। প্লিজ।"], ["পড়ো। এখনই।", "শেষ সতর্কতা।", "আমি খুশি নই।"], ["দেরি হয়ে গেছে!", "আজকের শেষ সুযোগ!", "ঘুমের আগে এক রাউন্ড?"], ["আজ পরীক্ষা। চলো!", "তুমি পারবে!"]],
  id: [["Siap. Banget.", "Ujian? Sini.", "Beres."], ["Jauh di depan!", "Keren banget!", "Lagi on fire!"], ["Kerja bagus!", "Pertahankan!", "Bangga sama kamu!"], ["Sesuai rencana", "Pelan tapi pasti.", "Ada 3 menit?"], ["Satu ronde?", "Halo? Pelajaran?", "Kangen aku?"], ["Kita tertinggal…", "Ayo belajar!", "Aku cemas…"], ["Ke mana saja?", "Serius?", "Belajar. Tolong."], ["Belajar. Sekarang.", "Peringatan terakhir.", "Aku nggak senang."], ["Sudah malam!", "Kesempatan terakhir!", "Satu ronde sebelum tidur?"], ["Ujian hari ini. Ayo!", "Kamu pasti bisa!"]],
  ja: [["準備万端。", "テスト？どんと来い。", "もう完璧。"], ["かなり先行中！", "すごい勢い！", "今日は絶好調！"], ["いい調子！", "その調子！", "えらいね！"], ["予定どおり", "コツコツいこう。", "3分ある？"], ["ちょっとやる？", "もしもし？レッスンは？", "さみしかった？"], ["遅れてきてる…", "お願い、勉強して！", "ドキドキする…"], ["どこ行ってたの？", "本気？", "勉強して。お願い。"], ["勉強。今すぐ。", "最後の警告。", "怒ってるよ。"], ["もう遅いよ！", "今日最後のチャンス！", "寝る前に1回やる？"], ["今日はテスト。いける！", "きっとできる！"]],
  ko: [["준비 완료.", "시험? 덤벼.", "문제없어."], ["한참 앞서 있어!", "대단해!", "오늘 불타오르네!"], ["잘했어!", "계속 이렇게!", "네가 자랑스러워!"], ["계획대로야", "꾸준함이 이겨.", "3분 있어?"], ["한 판 할까?", "여보세요? 레슨은?", "나 보고 싶었지?"], ["뒤처지고 있어…", "제발 공부하자!", "긴장돼…"], ["어디 갔었어?", "진심이야?", "공부해. 제발."], ["공부해. 지금.", "마지막 경고야.", "나 화났어."], ["벌써 늦었어!", "오늘 마지막 기회!", "자기 전에 한 판?"], ["오늘 시험. 가자!", "넌 할 수 있어!"]],
  vi: [["Sẵn sàng. Thật.", "Thi à? Chơi luôn.", "Chắc rồi."], ["Vượt xa rồi!", "Nhìn bạn kìa!", "Hôm nay bùng cháy!"], ["Giỏi lắm!", "Cứ thế nhé!", "Tự hào về bạn!"], ["Đúng tiến độ", "Chậm mà chắc.", "Có 3 phút không?"], ["Một vòng nhanh?", "Alô? Bài học?", "Nhớ mình không?"], ["Đang tụt lại…", "Học đi mà!", "Mình lo quá…"], ["Bạn đi đâu vậy?", "Thật hả?", "Học đi. Làm ơn."], ["Học. Ngay.", "Cảnh báo cuối.", "Mình không vui."], ["Muộn rồi đó!", "Cơ hội cuối hôm nay!", "Một vòng trước khi ngủ?"], ["Thi hôm nay. Cố lên!", "Bạn làm được!"]],
  zh: [["准备好了。", "考试？来吧。", "稳了。"], ["遥遥领先！", "太厉害了！", "今天状态超好！"], ["干得好！", "继续保持！", "为你骄傲！"], ["正按计划", "稳扎稳打。", "有3分钟吗？"], ["来一轮？", "喂？课呢？", "想我了吗？"], ["我们落后了…", "快学习吧！", "我好紧张…"], ["你去哪了？", "认真的吗？", "学习。拜托。"], ["学习。现在。", "最后警告。", "我不高兴。"], ["已经很晚了！", "今天最后的机会！", "睡前来一轮？"], ["今天考试，加油！", "你可以的！"]],
};

/** After a course loads, after every round and after the exam date changes. */
export function widgetSync({ slug, examDate, lessons, firstDay }) {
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
  // say.<mood> is the first line, say.<mood>.1 and .2 the variants (the widget picks one a day).
  (SAY[lang()] || SAY.en).forEach((lines, i) => lines.forEach((line, j) => { txt["say." + MOODS[i] + (j ? "." + j : "")] = line; }));
  w.set({ slug, examDate: examDate || "", start, lessons, days, txt }).catch(() => {});
}

/** Sign-out: the widget goes back to "Open Kvizoo". */
export const widgetClear = () => { W()?.clear().catch(() => {}); };

/** A tap on the widget opened the app. "date" (the "Next test?" widget) opens the exam date sheet. */
export function widgetOnOpen(openDate) {
  const w = W(); if (!w) return;
  let last = 0; // the tap can arrive both as the event and from takeLaunch; open the sheet once
  const go = a => { if (a === "date" && Date.now() - last > 3000) { last = Date.now(); openDate(); } };
  w.addListener("open", e => go(e?.action)).catch?.(() => {});
  w.takeLaunch().then(r => go(r?.action)).catch(() => {});
}
