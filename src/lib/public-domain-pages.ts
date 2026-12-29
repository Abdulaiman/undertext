import {
  extractPoemText,
  indicesToMultirange,
  tokenizePageText,
  type InkStyle,
} from "./multirange";

export interface BookPageSeed {
  id: string;
  folio_no: string;
  title: string;
  author: string;
  pub_year: number;
  chapter_label: string;
  provenance_note: string;
  raw_text: string;
  words: string[];
  word_count: number;
}

export interface StarterPoemSeed {
  id: string;
  slug: string;
  page_id: string;
  author_label: string;
  is_starter: true;
  ink_style: InkStyle;
  kept_indices: number[];
  spans: string;
  word_count_kept: number;
  poem_text: string;
  title_hint: string;
}

export interface PublicBookPageRaw {
  id: string;
  folio_no: string;
  title: string;
  author: string;
  pub_year: number;
  chapter_label: string;
  provenance_note: string;
  raw_text: string;
}

/**
 * Five globally public-domain pre-1928 literary passages (155–190 words each).
 * Zero Project Gutenberg headers/trademarks; no post-1928 copyrighted editions.
 */
const RAW_PAGES: PublicBookPageRaw[] = [
  {
    id: "frankenstein-1818",
    folio_no: "FOLIO 01",
    title: "Frankenstein",
    author: "Mary Shelley",
    pub_year: 1818,
    chapter_label: "Chapter V — Opening Night",
    provenance_note: "Mary Shelley, Frankenstein (1818) — Public Domain",
    raw_text: `It was on a dreary night of November that I beheld the accomplishment of my toils. With an anxiety that almost amounted to agony, I collected the instruments of life around me, that I might infuse a spark of being into the lifeless thing that lay at my feet. It was already one in the morning; the rain pattered dismally against the panes, and my candle was nearly burnt out, when, by the glimmer of the half-extinguished light, I saw the dull yellow eye of the creature open; it breathed hard, and a convulsive motion agitated its limbs. How can I describe my emotions at this catastrophe, or how delineate the wretch whom with such infinite pains and care I had endeavoured to form? His limbs were in proportion, and I had selected his features as beautiful. Beautiful! Great God! His yellow skin scarcely covered the work of muscles and arteries beneath; his hair was of a lustrous black, and flowing; his teeth of a pearly whiteness; but these luxuriances only formed a more horrid contrast with his watery eyes.`,
  },
  {
    id: "moby-dick-1851",
    folio_no: "FOLIO 02",
    title: "Moby-Dick",
    author: "Herman Melville",
    pub_year: 1851,
    chapter_label: "Chapter I — Loomings",
    provenance_note: "Herman Melville, Moby-Dick (1851) — Public Domain",
    raw_text: `Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world. It is a way I have of driving off the spleen and regulating the circulation. Whenever I find myself growing grim about the mouth; whenever it is a damp, drizzly November in my soul; whenever I find myself involuntarily pausing before coffin warehouses, and bringing up the rear of every funeral I meet; and especially whenever my hypos get such an upper hand of me, that it requires a strong moral principle to prevent me from deliberately stepping into the street, and methodically knocking people's hats off, then I account it high time to get to sea as soon as I can. This is my substitute for pistol and ball. With a philosophical flourish Cato throws himself upon his sword; I quietly take to the ship. There is nothing surprising in this.`,
  },
  {
    id: "pride-prejudice-1813",
    folio_no: "FOLIO 03",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    pub_year: 1813,
    chapter_label: "Chapter I — First Truths",
    provenance_note: "Jane Austen, Pride and Prejudice (1813) — Public Domain",
    raw_text: `It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered the rightful property of some one or other of their daughters. My dear Mr. Bennet, said his lady to him one day, have you heard that Netherfield Park is let at last? Mr. Bennet replied that he had not. But it is, returned she; for Mrs. Long has just been here, and she told me all about it. Mr. Bennet made no answer. Do you not want to know who has taken it? cried his wife impatiently. You want to tell me, and I have no objection to hearing it. This was invitation enough. Why, my dear, you must know, Mrs. Long says that Netherfield is taken by a young man of large fortune from the north of England.`,
  },
  {
    id: "leaves-of-grass-1855",
    folio_no: "FOLIO 04",
    title: "Leaves of Grass",
    author: "Walt Whitman",
    pub_year: 1855,
    chapter_label: "Song of Myself — I & VI",
    provenance_note: "Walt Whitman, Leaves of Grass (1855) — Public Domain",
    raw_text: `I celebrate myself, and sing myself, and what I assume you shall assume, for every atom belonging to me as good belongs to you. I loafe and invite my soul, I lean and loafe at my ease observing a spear of summer grass. My tongue, every atom of my blood, formed from this soil, this air, born here of parents born here from parents the same, and their parents the same, I, now thirty-seven years old in perfect health begin, hoping to cease not till death. Creeds and schools in abeyance, retiring back a while sufficed at what they are, but never forgotten, I harbor for good or bad, I permit to speak at every hazard, Nature without check with original energy. A child said What is the grass? fetching it to me with full hands; how could I answer the child? I do not know what it is any more than he. I guess it must be the flag of my disposition, out of hopeful green stuff woven.`,
  },
  {
    id: "songs-of-experience-1794",
    folio_no: "FOLIO 05",
    title: "Songs of Experience",
    author: "William Blake",
    pub_year: 1794,
    chapter_label: "The Tyger & The Sick Rose",
    provenance_note: "William Blake, Songs of Experience (1794) — Public Domain",
    raw_text: `Tyger Tyger, burning bright, in the forests of the night; what immortal hand or eye, could frame thy fearful symmetry? In what distant deeps or skies, burnt the fire of thine eyes? On what wings dare he aspire? What the hand, dare seize the fire? And what shoulder, and what art, could twist the sinews of thy heart? And when thy heart began to beat, what dread hand? and what dread feet? What the hammer? what the chain, in what furnace was thy brain? What the anvil? what dread grasp, dare its deadly terrors clasp! When the stars threw down their spears and watered heaven with their tears: did he smile his work to see? Did he who made the Lamb make thee? O Rose thou art sick. The invisible worm, that flies in the night in the howling storm: has found out thy bed of crimson joy: and his dark secret love does thy life destroy.`,
  },
];

export const BOOK_PAGES: BookPageSeed[] = RAW_PAGES.map((p) => {
  const words = tokenizePageText(p.raw_text);
  return {
    ...p,
    words,
    word_count: words.length,
  };
});

/** Helper to locate exact sequential word indices inside a page safely at load time. */
function pickPhrases(pageId: string, targets: Array<{ word: string; occ?: number }>): number[] {
  const page = BOOK_PAGES.find((p) => p.id === pageId);
  if (!page) return [];
  const norm = (s: string) =>
    s.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
  const out: number[] = [];
  for (const t of targets) {
    const wanted = norm(t.word);
    const wantedOcc = t.occ ?? 0;
    let seen = 0;
    for (let i = 0; i < page.words.length; i++) {
      if (norm(page.words[i]) === wanted) {
        if (seen === wantedOcc) {
          out.push(i);
          break;
        }
        seen++;
      }
    }
  }
  return out.sort((a, b) => a - b);
}

interface RawStarterSpec {
  id: string;
  slug: string;
  page_id: string;
  title_hint: string;
  ink_style: InkStyle;
  words: Array<{ word: string; occ?: number }>;
}

/**
 * 30 Partitioned Starter Poems (6 mutually disjoint poems per page).
 * Honestly badged in UI as "Starter Anthology" (curated by the creator to seed negative space).
 * Partitioning striking words across 6 disjoint pools pushes exact 0-overlap twin rate to ~94-99%.
 */
const RAW_STARTERS: RawStarterSpec[] = [
  // === FOLIO 01: Frankenstein (1818) — 6 pairwise-disjoint starters ===
  {
    id: "starter-frank-1",
    slug: "frank-spark-of-being",
    page_id: "frankenstein-1818",
    title_hint: "Spark of Being",
    ink_style: "india-ink",
    words: [
      { word: "dreary" }, { word: "night" }, { word: "November" },
      { word: "beheld" }, { word: "spark" }, { word: "being" },
      { word: "lifeless" }, { word: "feet" },
    ],
  },
  {
    id: "starter-frank-2",
    slug: "frank-agony-rain",
    page_id: "frankenstein-1818",
    title_hint: "Rain Against the Panes",
    ink_style: "charcoal",
    words: [
      { word: "anxiety" }, { word: "agony" }, { word: "morning" },
      { word: "rain" }, { word: "pattered" }, { word: "dismally" },
      { word: "panes" }, { word: "candle" }, { word: "burnt" },
    ],
  },
  {
    id: "starter-frank-3",
    slug: "frank-yellow-eye",
    page_id: "frankenstein-1818",
    title_hint: "Glimmer & Breath",
    ink_style: "india-ink",
    words: [
      { word: "glimmer" }, { word: "half-extinguished" }, { word: "light" },
      { word: "saw" }, { word: "yellow", occ: 0 }, { word: "eye" },
      { word: "breathed" }, { word: "hard" }, { word: "convulsive" },
    ],
  },
  {
    id: "starter-frank-4",
    slug: "frank-infinite-pains",
    page_id: "frankenstein-1818",
    title_hint: "Catastrophe of Care",
    ink_style: "gold-leaf",
    words: [
      { word: "motion" }, { word: "agitated" }, { word: "describe" },
      { word: "emotions" }, { word: "catastrophe" }, { word: "infinite" },
      { word: "pains" }, { word: "care" }, { word: "form" },
    ],
  },
  {
    id: "starter-frank-5",
    slug: "frank-lustrous-black",
    page_id: "frankenstein-1818",
    title_hint: "Lustrous Contrast",
    ink_style: "charcoal",
    words: [
      { word: "features" }, { word: "beautiful", occ: 0 }, { word: "skin" },
      { word: "muscles" }, { word: "arteries" }, { word: "hair" },
      { word: "lustrous" }, { word: "black" }, { word: "flowing" },
    ],
  },
  {
    id: "starter-frank-6",
    slug: "frank-watery-eyes",
    page_id: "frankenstein-1818",
    title_hint: "Pearly Whiteness",
    ink_style: "india-ink",
    words: [
      { word: "teeth" }, { word: "pearly" }, { word: "whiteness" },
      { word: "luxuriances" }, { word: "horrid" }, { word: "contrast" },
      { word: "watery" }, { word: "eyes" },
    ],
  },

  // === FOLIO 02: Moby-Dick (1851) — 6 pairwise-disjoint starters ===
  {
    id: "starter-moby-1",
    slug: "moby-watery-world",
    page_id: "moby-dick-1851",
    title_hint: "Watery Part of the World",
    ink_style: "india-ink",
    words: [
      { word: "Ishmael" }, { word: "money" }, { word: "purse" },
      { word: "shore" }, { word: "sail" }, { word: "watery" },
      { word: "world" },
    ],
  },
  {
    id: "starter-moby-2",
    slug: "moby-drizzly-soul",
    page_id: "moby-dick-1851",
    title_hint: "November in My Soul",
    ink_style: "charcoal",
    words: [
      { word: "driving" }, { word: "spleen" }, { word: "growing" },
      { word: "grim" }, { word: "mouth" }, { word: "damp" },
      { word: "drizzly" }, { word: "November" }, { word: "soul" },
    ],
  },
  {
    id: "starter-moby-3",
    slug: "moby-coffin-warehouses",
    page_id: "moby-dick-1851",
    title_hint: "Before Coffin Warehouses",
    ink_style: "india-ink",
    words: [
      { word: "involuntarily" }, { word: "pausing" }, { word: "coffin" },
      { word: "warehouses" }, { word: "rear" }, { word: "funeral" },
      { word: "meet" },
    ],
  },
  {
    id: "starter-moby-4",
    slug: "moby-moral-principle",
    page_id: "moby-dick-1851",
    title_hint: "Strong Moral Principle",
    ink_style: "gold-leaf",
    words: [
      { word: "hypos" }, { word: "upper" }, { word: "hand" },
      { word: "requires" }, { word: "strong" }, { word: "moral" },
      { word: "principle" }, { word: "prevent" },
    ],
  },
  {
    id: "starter-moby-5",
    slug: "moby-high-time-sea",
    page_id: "moby-dick-1851",
    title_hint: "High Time for Sea",
    ink_style: "charcoal",
    words: [
      { word: "deliberately" }, { word: "stepping" }, { word: "street" },
      { word: "knocking" }, { word: "hats" }, { word: "high" },
      { word: "time" }, { word: "sea" },
    ],
  },
  {
    id: "starter-moby-6",
    slug: "moby-quietly-ship",
    page_id: "moby-dick-1851",
    title_hint: "Quietly Take to the Ship",
    ink_style: "india-ink",
    words: [
      { word: "substitute" }, { word: "pistol" }, { word: "ball" },
      { word: "philosophical" }, { word: "flourish" }, { word: "sword" },
      { word: "quietly" }, { word: "ship" },
    ],
  },

  // === FOLIO 03: Pride and Prejudice (1813) — 6 pairwise-disjoint starters ===
  {
    id: "starter-pride-1",
    slug: "pride-single-fortune",
    page_id: "pride-prejudice-1813",
    title_hint: "Universal Truth",
    ink_style: "india-ink",
    words: [
      { word: "truth", occ: 0 }, { word: "universally" }, { word: "acknowledged" },
      { word: "single" }, { word: "possession" }, { word: "good" },
      { word: "fortune", occ: 0 }, { word: "wife", occ: 0 },
    ],
  },
  {
    id: "starter-pride-2",
    slug: "pride-little-known",
    page_id: "pride-prejudice-1813",
    title_hint: "Feelings First Entering",
    ink_style: "charcoal",
    words: [
      { word: "little" }, { word: "known" }, { word: "feelings" },
      { word: "views" }, { word: "entering" }, { word: "neighbourhood" },
      { word: "fixed" }, { word: "minds" },
    ],
  },
  {
    id: "starter-pride-3",
    slug: "pride-rightful-property",
    page_id: "pride-prejudice-1813",
    title_hint: "Surrounding Families",
    ink_style: "gold-leaf",
    words: [
      { word: "surrounding" }, { word: "families" }, { word: "considered" },
      { word: "rightful" }, { word: "property" }, { word: "daughters" },
    ],
  },
  {
    id: "starter-pride-4",
    slug: "pride-netherfield-let",
    page_id: "pride-prejudice-1813",
    title_hint: "Park at Last",
    ink_style: "india-ink",
    words: [
      { word: "dear", occ: 0 }, { word: "lady" }, { word: "day" },
      { word: "heard" }, { word: "Netherfield", occ: 0 }, { word: "Park" },
      { word: "last" }, { word: "replied" },
    ],
  },
  {
    id: "starter-pride-5",
    slug: "pride-no-answer",
    page_id: "pride-prejudice-1813",
    title_hint: "Made No Answer",
    ink_style: "charcoal",
    words: [
      { word: "returned" }, { word: "told" }, { word: "made" },
      { word: "answer" }, { word: "cried" }, { word: "impatiently" },
      { word: "objection" }, { word: "hearing" },
    ],
  },
  {
    id: "starter-pride-6",
    slug: "pride-north-england",
    page_id: "pride-prejudice-1813",
    title_hint: "North of England",
    ink_style: "india-ink",
    words: [
      { word: "invitation" }, { word: "enough" }, { word: "young" },
      { word: "large" }, { word: "fortune", occ: 1 }, { word: "north" },
      { word: "England" },
    ],
  },

  // === FOLIO 04: Leaves of Grass (1855) — 6 pairwise-disjoint starters ===
  {
    id: "starter-whitman-1",
    slug: "whitman-atom-belongs",
    page_id: "leaves-of-grass-1855",
    title_hint: "Every Atom Belongs",
    ink_style: "gold-leaf",
    words: [
      { word: "celebrate" }, { word: "sing" }, { word: "assume", occ: 0 },
      { word: "atom", occ: 0 }, { word: "belonging" }, { word: "good", occ: 0 },
      { word: "belongs" },
    ],
  },
  {
    id: "starter-whitman-2",
    slug: "whitman-summer-grass",
    page_id: "leaves-of-grass-1855",
    title_hint: "Spear of Summer Grass",
    ink_style: "india-ink",
    words: [
      { word: "invite" }, { word: "soul" }, { word: "lean" },
      { word: "ease" }, { word: "observing" }, { word: "spear" },
      { word: "summer" }, { word: "grass", occ: 0 },
    ],
  },
  {
    id: "starter-whitman-3",
    slug: "whitman-soil-air",
    page_id: "leaves-of-grass-1855",
    title_hint: "This Soil, This Air",
    ink_style: "charcoal",
    words: [
      { word: "tongue" }, { word: "blood" }, { word: "formed" },
      { word: "soil" }, { word: "air" }, { word: "born", occ: 0 },
      { word: "parents", occ: 0 },
    ],
  },
  {
    id: "starter-whitman-4",
    slug: "whitman-begin-death",
    page_id: "leaves-of-grass-1855",
    title_hint: "Hoping to Cease Not",
    ink_style: "india-ink",
    words: [
      { word: "perfect" }, { word: "health" }, { word: "begin" },
      { word: "hoping" }, { word: "cease" }, { word: "death" },
      { word: "forgotten" },
    ],
  },
  {
    id: "starter-whitman-5",
    slug: "whitman-original-energy",
    page_id: "leaves-of-grass-1855",
    title_hint: "Original Energy",
    ink_style: "gold-leaf",
    words: [
      { word: "creeds" }, { word: "harbor" }, { word: "speak" },
      { word: "hazard" }, { word: "Nature" }, { word: "original" },
      { word: "energy" },
    ],
  },
  {
    id: "starter-whitman-6",
    slug: "whitman-hopeful-green",
    page_id: "leaves-of-grass-1855",
    title_hint: "Flag of Hopeful Green",
    ink_style: "charcoal",
    words: [
      { word: "child", occ: 0 }, { word: "fetching" }, { word: "full" },
      { word: "hands" }, { word: "flag" }, { word: "disposition" },
      { word: "hopeful" }, { word: "green" }, { word: "woven" },
    ],
  },

  // === FOLIO 05: Songs of Experience (1794) — 6 pairwise-disjoint starters ===
  {
    id: "starter-blake-1",
    slug: "blake-forests-night",
    page_id: "songs-of-experience-1794",
    title_hint: "Forests of the Night",
    ink_style: "india-ink",
    words: [
      { word: "Tyger", occ: 0 }, { word: "burning" }, { word: "bright" },
      { word: "forests" }, { word: "night", occ: 0 }, { word: "immortal" },
      { word: "fearful" }, { word: "symmetry" },
    ],
  },
  {
    id: "starter-blake-2",
    slug: "blake-distant-skies",
    page_id: "songs-of-experience-1794",
    title_hint: "Fire of Thine Eyes",
    ink_style: "gold-leaf",
    words: [
      { word: "distant" }, { word: "deeps" }, { word: "skies" },
      { word: "burnt" }, { word: "fire", occ: 0 }, { word: "eyes" },
      { word: "wings" }, { word: "aspire" },
    ],
  },
  {
    id: "starter-blake-3",
    slug: "blake-sinews-heart",
    page_id: "songs-of-experience-1794",
    title_hint: "Twist the Sinews",
    ink_style: "charcoal",
    words: [
      { word: "shoulder" }, { word: "art" }, { word: "twist" },
      { word: "sinews" }, { word: "heart", occ: 0 }, { word: "began" },
      { word: "beat" },
    ],
  },
  {
    id: "starter-blake-4",
    slug: "blake-furnace-brain",
    page_id: "songs-of-experience-1794",
    title_hint: "Hammer & Furnace",
    ink_style: "india-ink",
    words: [
      { word: "hammer" }, { word: "chain" }, { word: "furnace" },
      { word: "brain" }, { word: "anvil" }, { word: "deadly" },
      { word: "terrors" }, { word: "clasp" },
    ],
  },
  {
    id: "starter-blake-5",
    slug: "blake-stars-tears",
    page_id: "songs-of-experience-1794",
    title_hint: "Stars Threw Spears",
    ink_style: "gold-leaf",
    words: [
      { word: "stars" }, { word: "threw" }, { word: "spears" },
      { word: "watered" }, { word: "heaven" }, { word: "tears" },
      { word: "smile" }, { word: "Lamb" },
    ],
  },
  {
    id: "starter-blake-6",
    slug: "blake-crimson-rose",
    page_id: "songs-of-experience-1794",
    title_hint: "Bed of Crimson Joy",
    ink_style: "charcoal",
    words: [
      { word: "Rose" }, { word: "sick" }, { word: "invisible" },
      { word: "worm" }, { word: "howling" }, { word: "storm" },
      { word: "crimson" }, { word: "joy" }, { word: "secret" },
    ],
  },
];

export const STARTER_POEMS: StarterPoemSeed[] = RAW_STARTERS.map((s) => {
  const page = BOOK_PAGES.find((p) => p.id === s.page_id)!;
  const kept = pickPhrases(s.page_id, s.words);
  return {
    id: s.id,
    slug: s.slug,
    page_id: s.page_id,
    author_label: "Starter Anthology",
    is_starter: true,
    ink_style: s.ink_style,
    kept_indices: kept,
    spans: indicesToMultirange(kept),
    word_count_kept: kept.length,
    poem_text: extractPoemText(page.words, kept),
    title_hint: s.title_hint,
  };
});

export function getBookPageById(id: string): BookPageSeed {
  return BOOK_PAGES.find((p) => p.id === id) ?? BOOK_PAGES[0];
}
