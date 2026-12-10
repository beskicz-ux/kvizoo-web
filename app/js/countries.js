// Country starts (Marek, 2026-12-10: "custom onboarding for each profile, the schooling system adjusted to the country").
// A bio link kvizoo.com/<name> opens /app/?c=<name>. That link, and nothing else, switches this device to that country's
// school levels, classes, schools, words, phone format and calendar. It holds only while the app is in the country's
// language; everyone else sees the setup as before. No level under high school: Kvizoo is for 15+.
// The US start (kvizoo.com/josie, 2026-12-10) was us.js; it is the "us" entry here.
// A level is [id in the draft, emoji, the level pc-api knows ("ss" high school, "vs" university)].
// A class is [symbol in subjects.js, name on the button, what the course writer gets]. School slugs are kept in
// pc-api's SCHOOLS too (supabase/functions/pc-api/index.ts): add a slug there whenever one is added here.
import { store } from "./util.js";

const US_PSYCH = ["psych", "Psych 101", "Introduction to Psychology (Psych 101)"], US_BIO = ["bio", "Biology 101", "General Biology I (Biology 101)"],
  US_ANAT = ["anat", "Anatomy & Physiology", "Human Anatomy and Physiology I"];

export const COUNTRIES = {
  us: {
    lang: "en", links: ["josie", "maya"], loc: "en-US", week: 0, phone: "+1 555 123 4567",
    levels: [["us_hs", "🏫", "ss"], ["us_cc", "📚", "vs"], ["us_col", "🎓", "vs"], ["us_nurse", "🩺", "vs"]],
    classes: {
      us_hs: [["psych", "AP Psychology", "AP Psychology"], ["hist", "US History", "US History"], ["bio", "Biology", "Biology"], ["chem", "Chemistry", "Chemistry"], ["math", "Algebra 2", "Algebra 2"]],
      us_cc: [US_PSYCH, US_ANAT, US_BIO, ["stats", "Intro to Statistics", "Introduction to Statistics"], ["math", "College Algebra", "College Algebra"]],
      us_col: [US_PSYCH, US_BIO, ["chem", "Gen Chem", "General Chemistry I"], ["micro", "Microeconomics", "Principles of Microeconomics"], US_ANAT],
      // kvizoo.com/maya (2026-12-10): pre-nursing students before the ATI TEAS
      us_nurse: [["bio", "TEAS Science", "ATI TEAS Science (anatomy and physiology, biology, chemistry, scientific reasoning)"], ["en", "TEAS Reading", "ATI TEAS Reading"], ["math", "TEAS Math", "ATI TEAS Math"], ["eng", "TEAS English", "ATI TEAS English and Language Usage"], US_ANAT],
    },
    where: { us_hs: "US high school", us_cc: "US community college", us_col: "US college", us_nurse: "US pre-nursing, ATI TEAS exam" },
    schools: [
      ["us-asu", "Arizona State", "Arizona State University"], ["us-fiu", "FIU", "Florida International University"],
      ["us-fsu", "Florida State", "Florida State University"], ["us-uga", "Georgia", "University of Georgia"],
      ["us-uiuc", "Illinois", "University of Illinois Urbana-Champaign"], ["us-iu", "Indiana", "Indiana University Bloomington"],
      ["us-umich", "Michigan", "University of Michigan"], ["us-msu", "Michigan State", "Michigan State University"],
      ["us-umn", "Minnesota", "University of Minnesota"], ["us-nyu", "NYU", "New York University"],
      ["us-osu", "Ohio State", "The Ohio State University"], ["us-psu", "Penn State", "Pennsylvania State University"],
      ["us-purdue", "Purdue", "Purdue University"], ["us-rutgers", "Rutgers", "Rutgers University"],
      ["us-tamu", "Texas A&M", "Texas A&M University"], ["us-berkeley", "UC Berkeley", "University of California, Berkeley"],
      ["us-ucf", "UCF", "University of Central Florida"], ["us-ucla", "UCLA", "University of California, Los Angeles"],
      ["us-uf", "UF", "University of Florida"], ["us-ut", "UT Austin", "The University of Texas at Austin"],
      ["us-uw", "Washington", "University of Washington"], ["us-wisc", "Wisconsin", "University of Wisconsin-Madison"],
    ],
    more: ["us-cc", "ss", "other"], hsLevel: "us_hs", ccLevel: "us_cc",
    text: {
      nhQ: "Do you have notes for this class?", nhNoSub: "Pick your class and we'll write them",
      topicLvQ: "What kind of school are you in?", topicLv_us_hs: "High school", topicLv_us_cc: "Community college",
      topicLv_us_col: "College", topicLv_us_nurse: "Pre-nursing (TEAS)", topicQ: "Which class is it?", topicQPh: "E.g. Intro to Sociology",
      topicOther: "Another class", "school_us-cc": "Community college",
      errbad_phone: "That phone number doesn't look right. Like +1 555 123 4567.",
    },
  },
  mx: {
    lang: "es", links: ["vale"], loc: "es-MX", week: 0, phone: "+52 55 1234 5678",
    levels: [["mx_prepa", "🏫", "ss"], ["mx_uni", "🎓", "vs"]],
    classes: {
      mx_prepa: [["math", "Matemáticas", "Matemáticas de preparatoria"], ["bio", "Biología", "Biología de preparatoria"], ["chem", "Química", "Química de preparatoria"], ["hist", "Historia de México", "Historia de México"], ["own", "Examen de admisión", "Examen de admisión a la universidad (UNAM, IPN)"]],
      mx_uni: [["law", "Derecho Romano", "Derecho Romano (primer año de Derecho)"], ["anat", "Anatomía", "Anatomía humana"], ["acc", "Contabilidad", "Contabilidad financiera"], ["micro", "Microeconomía", "Microeconomía"], ["psych", "Psicología General", "Psicología General"]],
    },
    where: { mx_prepa: "preparatoria en México", mx_uni: "universidad en México" },
    schools: [
      ["mx-unam", "UNAM", "Universidad Nacional Autónoma de México"], ["mx-ipn", "IPN", "Instituto Politécnico Nacional"],
      ["mx-uam", "UAM", "Universidad Autónoma Metropolitana"], ["mx-udg", "UdeG", "Universidad de Guadalajara"],
      ["mx-uanl", "UANL", "Universidad Autónoma de Nuevo León"], ["mx-buap", "BUAP", "Benemérita Universidad Autónoma de Puebla"],
      ["mx-tec", "Tec de Monterrey", "Instituto Tecnológico y de Estudios Superiores de Monterrey"], ["mx-ibero", "Ibero", "Universidad Iberoamericana"],
      ["mx-itam", "ITAM", "Instituto Tecnológico Autónomo de México"], ["mx-uv", "UV", "Universidad Veracruzana"],
    ],
    more: ["ss", "other"], hsLevel: "mx_prepa",
    text: {
      topicLv_mx_prepa: "Prepa", topicLv_mx_uni: "Universidad", topicQPh: "P. ej. Derecho Romano", school_ss: "Prepa",
      errbad_phone: "Ese número no parece correcto. Por ejemplo +52 55 1234 5678.",
    },
  },
  fr: {
    lang: "fr", links: ["ines"], loc: "fr-FR", week: 1, phone: "+33 6 12 34 56 78",
    levels: [["fr_lycee", "🏫", "ss"], ["fr_univ", "🎓", "vs"]],
    classes: {
      fr_lycee: [["math", "Maths", "Mathématiques (lycée, bac)"], ["phys", "Physique-chimie", "Physique-chimie (lycée, bac)"], ["bio", "SVT", "SVT (lycée, bac)"], ["hist", "Histoire-géo", "Histoire-géographie (lycée, bac)"], ["own", "Philo", "Philosophie (terminale, bac)"]],
      fr_univ: [["bio", "PASS - Biologie cellulaire", "PASS : biologie cellulaire (première année de médecine)"], ["anat", "PASS - Anatomie", "PASS : anatomie (première année de médecine)"], ["law", "Droit civil (L1)", "Droit civil, licence 1"], ["micro", "Économie (L1)", "Microéconomie, licence 1"], ["psych", "Psychologie (L1)", "Psychologie, licence 1"]],
    },
    where: { fr_lycee: "lycée en France", fr_univ: "université en France" },
    schools: [
      ["fr-sorbonne", "Sorbonne Université", "Sorbonne Université"], ["fr-upc", "Paris Cité", "Université Paris Cité"],
      ["fr-saclay", "Paris-Saclay", "Université Paris-Saclay"], ["fr-p1", "Paris 1", "Université Paris 1 Panthéon-Sorbonne"],
      ["fr-assas", "Assas", "Université Paris-Panthéon-Assas"], ["fr-lyon1", "Lyon 1", "Université Claude Bernard Lyon 1"],
      ["fr-amu", "Aix-Marseille", "Aix-Marseille Université"], ["fr-bordeaux", "Bordeaux", "Université de Bordeaux"],
      ["fr-lille", "Lille", "Université de Lille"], ["fr-montpellier", "Montpellier", "Université de Montpellier"],
      ["fr-strasbourg", "Strasbourg", "Université de Strasbourg"], ["fr-toulouse", "Toulouse", "Université Toulouse"],
      ["fr-nantes", "Nantes", "Nantes Université"],
    ],
    more: ["ss", "other"], hsLevel: "fr_lycee",
    text: {
      topicLv_fr_lycee: "Lycée", topicLv_fr_univ: "Fac / université", topicQPh: "Ex. PASS - anatomie", school_ss: "Lycée",
      errbad_phone: "Ce numéro ne semble pas correct. Par exemple +33 6 12 34 56 78.",
    },
  },
  de: {
    lang: "de", links: ["lena"], loc: "de-DE", week: 1, phone: "+49 151 23456789",
    levels: [["de_gym", "🏫", "ss"], ["de_uni", "🎓", "vs"]],
    classes: {
      de_gym: [["math", "Mathe", "Mathematik (Gymnasium, Abitur)"], ["bio", "Bio", "Biologie (Gymnasium, Abitur)"], ["chem", "Chemie", "Chemie (Gymnasium, Abitur)"], ["hist", "Geschichte", "Geschichte (Gymnasium, Abitur)"], ["en", "Englisch", "Englisch (Gymnasium, Abitur)"]],
      de_uni: [["acc", "Rechnungswesen", "Rechnungswesen / Buchführung (BWL, 1. Semester)"], ["micro", "Mikroökonomik", "Mikroökonomik (1. Semester)"], ["anat", "Anatomie", "Anatomie (Medizin, Vorklinik)"], ["psych", "Psychologie", "Einführung in die Psychologie"], ["law", "BGB AT", "BGB Allgemeiner Teil (Jura, 1. Semester)"]],
    },
    where: { de_gym: "Gymnasium in Deutschland", de_uni: "Universität in Deutschland" },
    schools: [
      ["de-lmu", "LMU München", "Ludwig-Maximilians-Universität München"], ["de-tum", "TU München", "Technische Universität München"],
      ["de-koeln", "Uni Köln", "Universität zu Köln"], ["de-hamburg", "Uni Hamburg", "Universität Hamburg"],
      ["de-frankfurt", "Goethe-Uni", "Goethe-Universität Frankfurt am Main"], ["de-fu", "FU Berlin", "Freie Universität Berlin"],
      ["de-hu", "HU Berlin", "Humboldt-Universität zu Berlin"], ["de-mannheim", "Uni Mannheim", "Universität Mannheim"],
      ["de-muenster", "Uni Münster", "Universität Münster"], ["de-heidelberg", "Uni Heidelberg", "Universität Heidelberg"],
      ["de-rwth", "RWTH Aachen", "RWTH Aachen University"], ["de-fernuni", "FernUni Hagen", "FernUniversität in Hagen"],
    ],
    more: ["ss", "other"], hsLevel: "de_gym",
    text: {
      topicLv_de_gym: "Schule / Abi", topicLv_de_uni: "Uni / Hochschule", topicQPh: "Z. B. Rechnungswesen", school_ss: "Schule",
      errbad_phone: "Die Nummer sieht nicht richtig aus. Zum Beispiel +49 151 23456789.",
    },
  },
  br: {
    lang: "pt", links: ["bia"], loc: "pt-BR", week: 0, phone: "+55 11 91234-5678",
    levels: [["br_em", "🏫", "ss"], ["br_fac", "🎓", "vs"], ["br_oab", "⚖️", "vs"]],
    classes: {
      br_em: [["math", "Matemática (ENEM)", "Matemática para o ENEM"], ["bio", "Biologia (ENEM)", "Biologia para o ENEM"], ["chem", "Química (ENEM)", "Química para o ENEM"], ["hist", "História (ENEM)", "História para o ENEM"], ["own", "Redação (ENEM)", "Redação do ENEM"]],
      br_fac: [["anat", "Anatomia", "Anatomia humana"], ["law", "Direito Civil", "Direito Civil"], ["acc", "Contabilidade", "Contabilidade geral"], ["psych", "Psicologia", "Introdução à Psicologia"], ["math", "Cálculo I", "Cálculo I"]],
      br_oab: [["law", "Ética Profissional", "Ética Profissional para a 1ª fase da OAB"], ["civics", "Direito Constitucional", "Direito Constitucional para a 1ª fase da OAB"], ["law", "Direito Civil", "Direito Civil para a 1ª fase da OAB"], ["law", "Direito Penal", "Direito Penal para a 1ª fase da OAB"], ["law", "Processo Civil", "Direito Processual Civil para a 1ª fase da OAB"]],
    },
    where: { br_em: "ensino médio no Brasil, ENEM", br_fac: "faculdade no Brasil", br_oab: "Exame de Ordem (OAB), 1ª fase, prova objetiva" },
    schools: [
      ["br-usp", "USP", "Universidade de São Paulo"], ["br-unicamp", "Unicamp", "Universidade Estadual de Campinas"],
      ["br-unesp", "UNESP", "Universidade Estadual Paulista"], ["br-ufrj", "UFRJ", "Universidade Federal do Rio de Janeiro"],
      ["br-ufmg", "UFMG", "Universidade Federal de Minas Gerais"], ["br-unb", "UnB", "Universidade de Brasília"],
      ["br-ufrgs", "UFRGS", "Universidade Federal do Rio Grande do Sul"], ["br-ufpe", "UFPE", "Universidade Federal de Pernambuco"],
      ["br-pucsp", "PUC-SP", "Pontifícia Universidade Católica de São Paulo"], ["br-mackenzie", "Mackenzie", "Universidade Presbiteriana Mackenzie"],
      ["br-estacio", "Estácio", "Universidade Estácio de Sá"], ["br-uninove", "Uninove", "Universidade Nove de Julho"],
    ],
    more: ["br-formado", "ss", "other"], hsLevel: "br_em", gradLevel: "br_oab",
    text: {
      topicLv_br_em: "Ensino médio / ENEM", topicLv_br_fac: "Faculdade", topicLv_br_oab: "OAB / concursos", topicQPh: "Ex.: Direito Constitucional",
      school_ss: "Ensino médio", "school_br-formado": "Já me formei",
      errbad_phone: "Esse número não parece certo. Por exemplo +55 11 91234-5678.",
    },
  },
  eg: {
    lang: "ar", links: ["salma"], loc: "ar-EG", week: 6, phone: "+20 10 1234 5678",
    levels: [["eg_thanawy", "🏫", "ss"], ["eg_uni", "🎓", "vs"]],
    classes: {
      eg_thanawy: [["math", "رياضيات", "رياضيات - الثانوية العامة (مصر)"], ["bio", "أحياء", "أحياء - الثانوية العامة (مصر)"], ["chem", "كيمياء", "كيمياء - الثانوية العامة (مصر)"], ["phys", "فيزياء", "فيزياء - الثانوية العامة (مصر)"], ["en", "إنجليزي", "اللغة الإنجليزية - الثانوية العامة (مصر)"]],
      eg_uni: [["acc", "مبادئ المحاسبة", "مبادئ المحاسبة - كلية التجارة"], ["micro", "مبادئ الاقتصاد", "مبادئ الاقتصاد - كلية التجارة"], ["mkt", "مبادئ الإدارة", "مبادئ الإدارة - كلية التجارة"], ["anat", "تشريح", "تشريح - كلية الطب"], ["psych", "علم النفس", "مقدمة في علم النفس"]],
    },
    where: { eg_thanawy: "الثانوية العامة في مصر", eg_uni: "جامعة في مصر" },
    schools: [
      ["eg-cu", "جامعة القاهرة", "Cairo University"], ["eg-asu", "عين شمس", "Ain Shams University"],
      ["eg-alex", "جامعة الإسكندرية", "Alexandria University"], ["eg-mans", "جامعة المنصورة", "Mansoura University"],
      ["eg-azhar", "جامعة الأزهر", "Al-Azhar University"], ["eg-helwan", "جامعة حلوان", "Helwan University"],
      ["eg-assiut", "جامعة أسيوط", "Assiut University"], ["eg-zu", "جامعة الزقازيق", "Zagazig University"],
      ["eg-tanta", "جامعة طنطا", "Tanta University"], ["eg-auc", "الجامعة الأمريكية", "The American University in Cairo"],
    ],
    more: ["ss", "other"], hsLevel: "eg_thanawy",
    text: {
      topicLv_eg_thanawy: "ثانوي", topicLv_eg_uni: "جامعة", topicQPh: "مثلاً: مبادئ المحاسبة", school_ss: "ثانوي",
      errbad_phone: "الرقم ده مش مظبوط. مثلاً +20 10 1234 5678.",
    },
  },
};

const BY_LINK = Object.fromEntries(Object.entries(COUNTRIES).flatMap(([code, c]) => c.links.map(l => [l, code])));
export const LINK_NAMES = Object.keys(BY_LINK);
export const linkCountry = search => BY_LINK[(new URLSearchParams(search).get("c") || "").toLowerCase()] || null;
// A country link switches this device to that country; any other visit leaves the choice as it was.
export const countryArrived = search => { const code = linkCountry(search); if (code) store.set("country", code); };
// The country this device was switched to (null when none). The old US switch (store "us", 2026-12-10) still counts.
const storedCode = () => { const c = store.get("country", null); return COUNTRIES[c] ? c : store.get("us", false) === true ? "us" : null; };
// The country in force: only while the app is in that country's language.
export const countryOf = lang => { const code = storedCode(); return code && COUNTRIES[code].lang === lang ? code : null; };
export const levelOf = level => { for (const [code, c] of Object.entries(COUNTRIES)) { const l = c.levels.find(x => x[0] === level); if (l) return { code, c, l }; } return null; };
export const classesOf = level => levelOf(level)?.c.classes[level] || [];
export const topicFor = (topic, level) => { const x = levelOf(level); return x?.c.where[level] ? `${topic}, ${x.c.where[level]}` : topic; };
export const slugsOf = code => code ? [...COUNTRIES[code].schools.map(s => s[0]), ...COUNTRIES[code].more] : [];
export const ALL_SLUGS = [...new Set(Object.keys(COUNTRIES).flatMap(slugsOf))];
