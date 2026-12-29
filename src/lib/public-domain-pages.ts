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

interface RawStarterSpec {
  id: string;
  slug: string;
  page_id: string;
  title_hint: string;
  ink_style: InkStyle;
  kept_indices: number[];
}

/**
 * 30 Hand-Crafted, Pairwise-Disjoint Starter Poems (6 per folio).
 * Honestly badged in UI as "Starter Anthology" (curated by the creator to seed negative space).
 * Every poem keeps natural connector words so it reads like real, grammatical blackout poetry
 * while sharing zero word positions with the other 5 starters on its page.
 */
const RAW_STARTERS: RawStarterSpec[] = [
  // === FOLIO 01: Frankenstein (1818) — 6 pairwise-disjoint poetic starters ===
  {
    id: "starter-frank-1",
    slug: "frank-spark-of-being",
    page_id: "frankenstein-1818",
    title_hint: "Spark of Being",
    ink_style: "india-ink",
    // "on a dreary night / I beheld / a spark of being / at my feet."
    kept_indices: [2, 3, 4, 5, 9, 10, 36, 37, 38, 39, 46, 47, 48],
  },
  {
    id: "starter-frank-2",
    slug: "frank-agony-rain",
    page_id: "frankenstein-1818",
    title_hint: "Rain Against the Panes",
    ink_style: "charcoal",
    // "in the morning; / the rain pattered / against the panes, / my candle was nearly burnt out,"
    kept_indices: [53, 54, 55, 56, 57, 58, 60, 61, 62, 64, 65, 66, 67, 68, 69],
  },
  {
    id: "starter-frank-3",
    slug: "frank-yellow-eye",
    page_id: "frankenstein-1818",
    title_hint: "Glimmer & Breath",
    ink_style: "india-ink",
    // "by the glimmer of / half-extinguished light, / I saw the yellow eye / of the creature open;"
    kept_indices: [71, 72, 73, 74, 76, 77, 78, 79, 80, 82, 83, 84, 85, 86, 87],
  },
  {
    id: "starter-frank-4",
    slug: "frank-infinite-pains",
    page_id: "frankenstein-1818",
    title_hint: "Catastrophe of Care",
    ink_style: "gold-leaf",
    // "How can I describe / my emotions / with infinite pains / I had endeavoured to form?"
    kept_indices: [98, 99, 100, 101, 102, 103, 113, 115, 116, 119, 120, 121, 122, 123],
  },
  {
    id: "starter-frank-5",
    slug: "frank-lustrous-black",
    page_id: "frankenstein-1818",
    title_hint: "Beneath the Skin",
    ink_style: "charcoal",
    // "His limbs were / beautiful. / His yellow skin scarcely covered / muscles and arteries beneath;"
    kept_indices: [124, 125, 126, 136, 140, 141, 142, 143, 144, 148, 149, 150, 151],
  },
  {
    id: "starter-frank-6",
    slug: "frank-watery-eyes",
    page_id: "frankenstein-1818",
    title_hint: "A Horrid Contrast",
    ink_style: "india-ink",
    // "his hair was / lustrous black, and flowing; / a horrid contrast / with his watery eyes."
    kept_indices: [152, 153, 154, 157, 158, 159, 160, 172, 174, 175, 176, 177, 178, 179],
  },

  // === FOLIO 02: Moby-Dick (1851) — 6 pairwise-disjoint poetic starters ===
  {
    id: "starter-moby-1",
    slug: "moby-watery-world",
    page_id: "moby-dick-1851",
    title_hint: "Watery Part of the World",
    ink_style: "india-ink",
    // "having little money / I thought I would sail / the watery world."
    kept_indices: [11, 12, 15, 27, 28, 29, 30, 31, 37, 38, 42],
  },
  {
    id: "starter-moby-2",
    slug: "moby-drizzly-soul",
    page_id: "moby-dick-1851",
    title_hint: "November in My Soul",
    ink_style: "charcoal",
    // "Whenever I find myself growing grim / whenever it is a damp, drizzly November in my soul;"
    kept_indices: [58, 59, 60, 61, 62, 63, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76],
  },
  {
    id: "starter-moby-3",
    slug: "moby-coffin-warehouses",
    page_id: "moby-dick-1851",
    title_hint: "Before Coffin Warehouses",
    ink_style: "india-ink",
    // "whenever I find myself involuntarily pausing before coffin warehouses, / every funeral I meet;"
    kept_indices: [77, 78, 79, 80, 81, 82, 83, 84, 85, 92, 93, 94, 95],
  },
  {
    id: "starter-moby-4",
    slug: "moby-moral-principle",
    page_id: "moby-dick-1851",
    title_hint: "Strong Moral Principle",
    ink_style: "gold-leaf",
    // "it requires a strong moral principle to prevent me / stepping into the street,"
    kept_indices: [109, 110, 111, 112, 113, 114, 115, 116, 117, 120, 121, 122, 123],
  },
  {
    id: "starter-moby-5",
    slug: "moby-high-time-sea",
    page_id: "moby-dick-1851",
    title_hint: "High Time for Sea",
    ink_style: "charcoal",
    // "then I account it high time to get to sea as soon as I can."
    kept_indices: [130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144],
  },
  {
    id: "starter-moby-6",
    slug: "moby-quietly-ship",
    page_id: "moby-dick-1851",
    title_hint: "Quietly Take to the Ship",
    ink_style: "india-ink",
    // "This is my substitute for pistol and ball. / I quietly take to the ship."
    kept_indices: [145, 146, 147, 148, 149, 150, 151, 152, 163, 164, 165, 166, 167, 168],
  },

  // === FOLIO 03: Pride and Prejudice (1813) — 6 pairwise-disjoint poetic starters ===
  {
    id: "starter-pride-1",
    slug: "pride-single-fortune",
    page_id: "pride-prejudice-1813",
    title_hint: "Universal Truth",
    ink_style: "india-ink",
    // "It is a truth universally acknowledged, / a single man / must be in want of a wife."
    kept_indices: [0, 1, 2, 3, 4, 5, 7, 8, 9, 16, 17, 18, 19, 20, 21, 22],
  },
  {
    id: "starter-pride-2",
    slug: "pride-little-known",
    page_id: "pride-prejudice-1813",
    title_hint: "Feelings First Entering",
    ink_style: "charcoal",
    // "However little known the feelings of such a man on his first entering a neighbourhood,"
    kept_indices: [23, 24, 25, 26, 27, 30, 31, 32, 33, 36, 37, 38, 39, 40, 41],
  },
  {
    id: "starter-pride-3",
    slug: "pride-rightful-property",
    page_id: "pride-prejudice-1813",
    title_hint: "Surrounding Families",
    ink_style: "gold-leaf",
    // "this truth is so well fixed in the minds of the surrounding families,"
    kept_indices: [42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54],
  },
  {
    id: "starter-pride-4",
    slug: "pride-netherfield-let",
    page_id: "pride-prejudice-1813",
    title_hint: "Park at Last",
    ink_style: "india-ink",
    // "My dear lady / have you heard that Netherfield Park is let at last?"
    kept_indices: [70, 71, 76, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90],
  },
  {
    id: "starter-pride-5",
    slug: "pride-no-answer",
    page_id: "pride-prejudice-1813",
    title_hint: "No Objection",
    ink_style: "charcoal",
    // "Do you not want to know / You want to tell me, / I have no objection"
    kept_indices: [122, 123, 124, 125, 126, 127, 136, 137, 138, 139, 140, 142, 143, 144, 145],
  },
  {
    id: "starter-pride-6",
    slug: "pride-north-england",
    page_id: "pride-prejudice-1813",
    title_hint: "North of England",
    ink_style: "india-ink",
    // "This was invitation enough. / a young man of large fortune from the north of England."
    kept_indices: [149, 150, 151, 152, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177],
  },

  // === FOLIO 04: Leaves of Grass (1855) — 6 pairwise-disjoint poetic starters ===
  {
    id: "starter-whitman-1",
    slug: "whitman-atom-belongs",
    page_id: "leaves-of-grass-1855",
    title_hint: "Every Atom Belongs",
    ink_style: "gold-leaf",
    // "I celebrate myself, and sing myself, / every atom belonging to me / belongs to you."
    kept_indices: [0, 1, 2, 3, 4, 5, 14, 15, 16, 17, 18, 21, 22, 23],
  },
  {
    id: "starter-whitman-2",
    slug: "whitman-summer-grass",
    page_id: "leaves-of-grass-1855",
    title_hint: "Spear of Summer Grass",
    ink_style: "india-ink",
    // "I loafe and invite my soul, / observing a spear of summer grass."
    kept_indices: [24, 25, 26, 27, 28, 29, 37, 38, 39, 40, 41, 42],
  },
  {
    id: "starter-whitman-3",
    slug: "whitman-soil-air",
    page_id: "leaves-of-grass-1855",
    title_hint: "This Soil, This Air",
    ink_style: "charcoal",
    // "My tongue, / my blood, formed from this soil, this air, born here"
    kept_indices: [43, 44, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57],
  },
  {
    id: "starter-whitman-4",
    slug: "whitman-begin-death",
    page_id: "leaves-of-grass-1855",
    title_hint: "Hoping to Cease Not",
    ink_style: "india-ink",
    // "I, / in perfect health begin, hoping to cease not till death."
    kept_indices: [71, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85],
  },
  {
    id: "starter-whitman-5",
    slug: "whitman-original-energy",
    page_id: "leaves-of-grass-1855",
    title_hint: "Original Energy",
    ink_style: "gold-leaf",
    // "never forgotten, / I permit to speak / Nature without check with original energy."
    kept_indices: [101, 102, 109, 110, 111, 112, 116, 117, 118, 119, 120, 121],
  },
  {
    id: "starter-whitman-6",
    slug: "whitman-hopeful-green",
    page_id: "leaves-of-grass-1855",
    title_hint: "Flag of Hopeful Green",
    ink_style: "charcoal",
    // "A child said What is the grass? / I guess it must be the flag / out of hopeful green stuff woven."
    kept_indices: [122, 123, 124, 125, 126, 127, 128, 153, 154, 155, 156, 157, 158, 159, 163, 164, 165, 166, 167, 168],
  },

  // === FOLIO 05: Songs of Experience (1794) — 6 pairwise-disjoint poetic starters ===
  {
    id: "starter-blake-1",
    slug: "blake-forests-night",
    page_id: "songs-of-experience-1794",
    title_hint: "Forests of the Night",
    ink_style: "india-ink",
    // "Tyger / burning bright, in the forests of the night; / what immortal hand / could frame thy fearful symmetry?"
    kept_indices: [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 16, 17, 18, 19],
  },
  {
    id: "starter-blake-2",
    slug: "blake-distant-skies",
    page_id: "songs-of-experience-1794",
    title_hint: "Fire of Thine Eyes",
    ink_style: "gold-leaf",
    // "In what distant deeps or skies, burnt the fire of thine eyes?"
    kept_indices: [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31],
  },
  {
    id: "starter-blake-3",
    slug: "blake-sinews-heart",
    page_id: "songs-of-experience-1794",
    title_hint: "Sinews of Thy Heart",
    ink_style: "charcoal",
    // "what / art, could twist the sinews of thy heart? / when thy heart began to beat,"
    kept_indices: [46, 50, 51, 52, 53, 54, 55, 56, 57, 59, 60, 61, 62, 63, 64],
  },
  {
    id: "starter-blake-4",
    slug: "blake-furnace-brain",
    page_id: "songs-of-experience-1794",
    title_hint: "Hammer & Furnace",
    ink_style: "india-ink",
    // "What / hammer? / in what furnace was thy brain? / dare its deadly terrors clasp!"
    kept_indices: [72, 74, 78, 79, 80, 81, 82, 83, 90, 91, 92, 93, 94],
  },
  {
    id: "starter-blake-5",
    slug: "blake-stars-tears",
    page_id: "songs-of-experience-1794",
    title_hint: "Stars Threw Spears",
    ink_style: "gold-leaf",
    // "When the stars threw down their spears and watered heaven with their tears:"
    kept_indices: [95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107],
  },
  {
    id: "starter-blake-6",
    slug: "blake-crimson-rose",
    page_id: "songs-of-experience-1794",
    title_hint: "Dark Secret Love",
    ink_style: "charcoal",
    // "O Rose thou art sick. The invisible worm, / has found out thy bed / his dark secret love does thy life destroy."
    kept_indices: [123, 124, 125, 126, 127, 128, 129, 130, 140, 141, 142, 143, 144, 149, 150, 151, 152, 153, 154, 155, 156],
  },
];

export const STARTER_POEMS: StarterPoemSeed[] = RAW_STARTERS.map((s) => {
  const page = BOOK_PAGES.find((p) => p.id === s.page_id)!;
  const kept = [...s.kept_indices].sort((a, b) => a - b);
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
