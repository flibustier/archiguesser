// Pure helpers of `task superadd` (no network, unit-tested): turn the page of a
// project, on ArchDaily above all, into a data.json entry.

export interface Page {
  name: string;
  architects: string[];
  city: string;
  country: string;
  year: string;
  photographers: string[];
  categories: string[];
  gallery: string; // address of the first picture's page, "" when there is none
}

export interface GalleryImage {
  id: string; // "6acf86257887fb018910720a"
  file: string; // "shanghai-grand-opera-house-snohetta_32.jpg"
  link: string;
  credit: string;
  isPlan: boolean;
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

export const decode = (html: string): string =>
  html
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
      String.fromCodePoint(parseInt(code, 16)),
    )
    .replace(/&([a-z]+);/gi, (entity, name) => ENTITIES[name] ?? entity);

const text = (html: string | undefined): string =>
  decode((html || "").replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();

// <meta property="…" content="…">, whatever the order of the attributes
const metaContent = (html: string, property: string): string | undefined =>
  [...html.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/g)]
    .map(([tag]) => tag)
    .find((tag) => new RegExp(`property=['"]${property}['"]`).test(tag))
    ?.match(/content=(['"])([\s\S]*?)\1/)?.[2];

const block = (html: string, className: string): string =>
  html.match(
    new RegExp(`<div class=['"]${className}['"]>([\\s\\S]*?)</div>`),
  )?.[1] || "";

// The names of a line of the specs: one link each, or plain text
const names = (html: string): string[] => {
  const links = [...html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map(
    ([, name]) => text(name),
  );

  return (
    links.length ? links : text(html.replace(/^.*?:/, "")).split(", ")
  ).filter(Boolean);
};

// "Sou Fujimoto Architects + Nicolas Laisné" -> two names, but "Brooks +
// Scarpa" is a single one when the specs say so
export const splitArchitects = (title: string, specs: string[]): string[] => {
  const compound = specs.filter(
    (name) => name.includes(" + ") && title.includes(name),
  );
  const protectedTitle = compound.reduce(
    (result, name, index) => result.replace(name, `\0${index}\0`),
    title,
  );

  return protectedTitle
    .split(" + ")
    .map((name) =>
      name.replace(/\0(\d+)\0/g, (_, index) => compound[Number(index)]).trim(),
    )
    .filter(Boolean);
};

// Words of ArchDaily's categories -> categories used in data.json
const CATEGORY_KEYWORDS: [RegExp, string][] = [
  [/museum/i, "museum"],
  [/gallery/i, "gallery"],
  [/librar/i, "library"],
  [/concert|opera|philharmon/i, "concert hall"],
  [/cultural|theat|performing/i, "cultural"],
  [
    /religious|worship|church|cathedral|chapel|mosque|temple|synagogue|monastery/i,
    "religious",
  ],
  [/skyscraper/i, "skyscraper"],
  [/\bhouses?\b(?<!opera house)/i, "house"],
  [/housing|apartment|residential/i, "housing"],
  [/office/i, "office"],
  [/pavilion/i, "pavilion"],
  [/bridge/i, "bridge"],
  [/stadium|arena/i, "stadium"],
  [/universit|college|campus|higher education/i, "university"],
  [/school|kindergarten/i, "school"],
  [/city hall|town hall/i, "city hall"],
  [/courthouse/i, "courthouse"],
  [/shopping|store|\bmall\b/i, "shopping"],
  [/\bparks?\b/i, "park"],
  [/swimming|aquatic/i, "aquatic"],
  [/infrastructure|station|airport|metro|transport/i, "infrastructure"],
  [/monument|memorial/i, "monument"],
  [/industrial|factory/i, "industrial"],
  [/refurbishment|renovation|adaptive reuse/i, "refurbishment"],
];

const CLASSICS = /^(?:AD|Architecture) Classics:\s*/i;

export const parsePage = (url: string, html: string): Page => {
  const title = text(
    metaContent(html, "og:title") ||
      html.match(/<title>([\s\S]*?)<\/title>/)?.[1],
  );

  if (!isArchDaily(url)) {
    // the other websites have nothing in common but their title
    return {
      name: title.split(" | ")[0],
      architects: [],
      city: "",
      country: "",
      year: "",
      photographers: [],
      categories: [],
      gallery: "",
    };
  }

  const slash = title.lastIndexOf(" / ");
  const name = slash === -1 ? title : title.slice(0, slash);
  const specs = names(block(html, "afd-specs__architects"));
  const location = text(block(html, "afd-specs__header-location")).split(", ");
  const category = text(block(html, "afd-specs__header-category"));
  const gallery = html.match(
    /class=['"]gallery-thumbs-link['"] href=['"]([^'"]+)['"]/,
  )?.[1];

  return {
    name: name.replace(CLASSICS, "").trim(),
    architects:
      slash === -1 ? specs : splitArchitects(title.slice(slash + 3), specs),
    city: location.slice(0, -1).join(", "),
    country: location[location.length - 1],
    year: html.match(/\/search\/projects\/year\/(\d{4})/)?.[1] || "",
    photographers: names(block(html, "afd-specs__photographers")),
    categories: [
      ...CATEGORY_KEYWORDS.filter(([pattern]) => pattern.test(category)).map(
        ([, name]) => name,
      ),
      ...(CLASSICS.test(name) ? ["Architecture Classics"] : []),
    ],
    gallery: gallery ? new URL(decode(gallery), url).href : "",
  };
};

export const isArchDaily = (url: string): boolean =>
  /(^|\.)archdaily\.[a-z.]+$/.test(new URL(url).hostname);

// "© Yumeng Zhu" -> "Yumeng Zhu", in the style of the existing credits
export const captionCredit = (
  caption: string,
  architects: string[],
  isPlan = false,
): string => {
  const [, credit] = caption.match(/©\s*(.*)$/) || [];
  const courtesy = caption.match(/^courtesy of (.*)$/i)?.[1];
  const author = (credit ?? (isPlan ? "" : caption)).trim();
  const isArchitect = (name: string) =>
    architects.some((architect) => architect.toLowerCase() === name);

  return (isPlan && !author) ||
    isArchitect((courtesy ?? author).trim().toLowerCase())
    ? "Courtesy of the Architect"
    : author;
};

// The page of a picture lists the whole gallery, with the credit of each one
export const parseGallery = (
  html: string,
  architects: string[],
): GalleryImage[] => {
  const json = html.match(/data-images=(['"])([\s\S]*?)\1/)?.[2];
  if (!json) {
    return [];
  }

  return (
    JSON.parse(decode(json)) as {
      link?: string;
      url_large?: string;
      type?: string;
      caption?: string | null;
    }[]
  ).map(({ link = "", url_large = "", type, caption }) => ({
    id: link.match(/^[0-9a-f]{24}/)?.[0] || "",
    file: decodeURIComponent(url_large.split("?")[0].split("/").pop() || ""),
    link,
    credit: captionCredit(
      text(caption || ""),
      architects,
      type === "MediaPlan",
    ),
    isPlan: type === "MediaPlan",
  }));
};

// Every photographer of the page, the one with the most pictures first
export const rankPhotographers = (
  images: GalleryImage[],
  listed: string[],
): string[] => {
  const count = new Map<string, number>();
  for (const { credit, isPlan } of images) {
    if (credit && !isPlan) {
      count.set(credit, (count.get(credit) || 0) + 1);
    }
  }
  const ranked = [...count].sort(([, a], [, b]) => b - a).map(([name]) => name);

  return [...new Set([...ranked, ...listed])];
};

// The main photographer by default ("*"), and the others on the first pictures,
// to be moved once the six pictures are chosen
export const prefillCopyrights = (
  photographers: string[],
): Record<string, string> => {
  const [main = "", ...others] = photographers;

  return Object.fromEntries([
    ["*", main],
    ...[1, 2, 3, 4, 5, 6].map((picture) => [
      String(picture),
      others[picture - 1] || "",
    ]),
  ]);
};

// --- architects, spelled as in data.json -----------------------------------

const plain = (name: string): string =>
  name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/ø/gi, "o")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

// Every architect of data.json, with their number of projects
export const architectsIn = (answers: string[]): Map<string, number> => {
  const count = new Map<string, number>();
  for (const answer of answers) {
    const parts = answer.split(" / ");
    if (parts.length > 2) {
      for (const name of parts.slice(1, -1).join(", ").split(", ")) {
        count.set(name, (count.get(name) || 0) + 1);
      }
    }
  }

  return count;
};

// "Bjarke Ingels Group (BIG)" is also written "BIG" or "Bjarke Ingels Group"
const spellings = (name: string): string[] => {
  const [, long, short] = name.match(/^(.+) \(([A-Z]{2,})\)$/) || [];
  const initials = (long || "").replace(/[^A-Z]/g, "");

  return long && initials === short ? [name, long, short] : [name];
};

// "Snohetta" -> "Snøhetta", "BIG" -> "Bjarke Ingels Group (BIG)"
export const knownSpelling = (
  name: string,
  known: Map<string, number>,
): string => {
  if (known.has(name)) {
    return name;
  }
  const [match] = [...known]
    .filter(([other]) =>
      spellings(other).some((spelling) => plain(spelling) === plain(name)),
    )
    .sort(([, a], [, b]) => b - a);

  return match ? match[0] : name;
};

// "Zaha Hadid Architects" and "Zaha Hadid" are both in use: which one to write
// is a choice, so they are only shown
export const similarArchitects = (
  name: string,
  known: Map<string, number>,
): string[] => {
  const contains = (a: string, b: string) => ` ${a} `.includes(` ${b} `);
  const words = plain(name);

  return [...known]
    .filter(([other]) => {
      const otherWords = plain(other);

      return (
        other !== name &&
        ((otherWords.includes(" ") && contains(words, otherWords)) ||
          (words.includes(" ") && contains(otherWords, words)))
      );
    })
    .sort(([, a], [, b]) => b - a)
    .map(([other, count]) => `${other} (${count})`);
};
