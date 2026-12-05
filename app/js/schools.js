// The schools of the "Which school are you at?" step (Marek, 2026-12-05): the biggest Czech universities by students, then a
// high school and "another school". Logos in img/schools/<slug>.png (128 px, from Wikimedia Commons; a missing one shows the
// short name's first letter). The slugs are what pc_accounts.school keeps; pc-api checks them against SCHOOL_SLUGS there.
export const SCHOOLS = [
  ["uk", "UK", "Univerzita Karlova"],
  ["muni", "MUNI", "Masarykova univerzita"],
  ["cvut", "ČVUT", "České vysoké učení technické v Praze"],
  ["vut", "VUT", "Vysoké učení technické v Brně"],
  ["upol", "UP", "Univerzita Palackého v Olomouci"],
  ["vse", "VŠE", "Vysoká škola ekonomická v Praze"],
  ["zcu", "ZČU", "Západočeská univerzita v Plzni"],
  ["vsb-tuo", "VŠB-TUO", "VŠB – Technická univerzita Ostrava"],
  ["mendelu", "MENDELU", "Mendelova univerzita v Brně"],
  ["czu", "ČZU", "Česká zemědělská univerzita v Praze"],
  ["jcu", "JU", "Jihočeská univerzita v Českých Budějovicích"],
  ["upce", "UPCE", "Univerzita Pardubice"],
  ["uhk", "UHK", "Univerzita Hradec Králové"],
  ["osu", "OSU", "Ostravská univerzita"],
  ["tul", "TUL", "Technická univerzita v Liberci"],
  ["utb", "UTB", "Univerzita Tomáše Bati ve Zlíně"],
  ["ujep", "UJEP", "Univerzita J. E. Purkyně v Ústí nad Labem"],
  ["vscht", "VŠCHT", "Vysoká škola chemicko-technologická v Praze"],
  ["slu", "SU", "Slezská univerzita v Opavě"],
];
export const SCHOOL_MORE = ["ss", "other"]; // a high school, another school: named by t("school_ss") / t("school_other")
export const SCHOOL_SLUGS = [...SCHOOLS.map(s => s[0]), ...SCHOOL_MORE];
