// The US start (Marek, 2026-12-10: "custom kvizoo link, also adjust the onboarding for this link (US schooling system)").
// kvizoo.com/josie, the bio link of the English Instagram series, opens /app/?c=josie. That link, and nothing else, switches
// this device to US school levels, classes, colleges, words and dates. It holds only while the app is in English; everyone
// else sees the setup as before. No level under high school: Kvizoo is for 15+.
import { store } from "./util.js";

const LINKS = ["josie"];
export const usLink = search => LINKS.includes((new URLSearchParams(search).get("c") || "").toLowerCase());
export const usArrived = search => { if (usLink(search)) store.set("us", true); };
export const usOn = () => store.get("us", false) === true;

// [id in the draft, emoji, the level pc-api knows]: community college and college are both "university" to the course writer.
export const US_LEVELS = [["us_hs", "🏫", "ss"], ["us_cc", "📚", "vs"], ["us_col", "🎓", "vs"]];
// Five classes a level, like the other lists: [symbol in subjects.js, name on the button, what the course writer gets].
const PSYCH = ["psych", "Psych 101", "Introduction to Psychology (Psych 101)"], BIO = ["bio", "Biology 101", "General Biology I (Biology 101)"],
  ANAT = ["anat", "Anatomy & Physiology", "Human Anatomy and Physiology I"];
const CLASSES = {
  us_hs: [["psych", "AP Psychology", "AP Psychology"], ["hist", "US History", "US History"], ["bio", "Biology", "Biology"], ["chem", "Chemistry", "Chemistry"], ["math", "Algebra 2", "Algebra 2"]],
  us_cc: [PSYCH, ANAT, BIO, ["stats", "Intro to Statistics", "Introduction to Statistics"], ["math", "College Algebra", "College Algebra"]],
  us_col: [PSYCH, BIO, ["chem", "Gen Chem", "General Chemistry I"], ["micro", "Microeconomics", "Principles of Microeconomics"], ANAT],
};
const WHERE = { us_hs: "US high school", us_cc: "US community college", us_col: "US college" };
export const usClasses = level => CLASSES[level] || [];
export const usTopic = (topic, level) => WHERE[level] ? `${topic}, ${WHERE[level]}` : topic;

// Big US colleges by name, A to Z, with a letter instead of a logo. pc-api keeps the same slugs (SCHOOLS there).
export const US_SCHOOLS = [
  ["us-asu", "Arizona State", "Arizona State University"],
  ["us-fiu", "FIU", "Florida International University"],
  ["us-fsu", "Florida State", "Florida State University"],
  ["us-uga", "Georgia", "University of Georgia"],
  ["us-uiuc", "Illinois", "University of Illinois Urbana-Champaign"],
  ["us-iu", "Indiana", "Indiana University Bloomington"],
  ["us-umich", "Michigan", "University of Michigan"],
  ["us-msu", "Michigan State", "Michigan State University"],
  ["us-umn", "Minnesota", "University of Minnesota"],
  ["us-nyu", "NYU", "New York University"],
  ["us-osu", "Ohio State", "The Ohio State University"],
  ["us-psu", "Penn State", "Pennsylvania State University"],
  ["us-purdue", "Purdue", "Purdue University"],
  ["us-rutgers", "Rutgers", "Rutgers University"],
  ["us-tamu", "Texas A&M", "Texas A&M University"],
  ["us-berkeley", "UC Berkeley", "University of California, Berkeley"],
  ["us-ucf", "UCF", "University of Central Florida"],
  ["us-ucla", "UCLA", "University of California, Los Angeles"],
  ["us-uf", "UF", "University of Florida"],
  ["us-ut", "UT Austin", "The University of Texas at Austin"],
  ["us-uw", "Washington", "University of Washington"],
  ["us-wisc", "Wisconsin", "University of Wisconsin-Madison"],
];
export const US_MORE = ["us-cc", "ss", "other"];
export const US_SLUGS = [...US_SCHOOLS.map(s => s[0]), ...US_MORE];

// Words that read differently in the US; every other text is the normal English one (i18n.js t()).
export const US_TEXT = {
  nhQ: "Do you have notes for this class?",
  nhNoSub: "Pick your class and we'll write them",
  topicLvQ: "What kind of school are you in?",
  topicLv_us_hs: "High school",
  topicLv_us_cc: "Community college",
  topicLv_us_col: "College",
  topicQ: "Which class is it?",
  topicQPh: "E.g. Intro to Sociology",
  topicOther: "Another class",
  "school_us-cc": "Community college",
  errbad_phone: "That phone number doesn't look right. Like +1 555 123 4567.",
};
