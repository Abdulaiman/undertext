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
 * 30 Hand-Crafted, Full-Page-Weaving Erasure Poems (6 per folio).
 * Honestly badged in UI as "Starter Anthology" (curated by the creator to seed negative space).
 * Rules enforced by `npm run test:math`:
 *   - 100% pairwise disjoint (`0` shared word positions) per folio
 *   - At most 3 consecutive source words (`maxConsecutive <= 3`)
 *   - Full-page weaving (`lastIdx - firstIdx >= 55`) so X-Ray braids poems through the same sentences
 */
const RAW_STARTERS: RawStarterSpec[] = [
  // === FOLIO 01: Frankenstein (1818) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-frank-1",
    slug: "frank-night-collected-me",
    page_id: "frankenstein-1818",
    title_hint: "Night Collected Me",
    ink_style: "india-ink",
    // "night / collected / me / into / morning / I / breathed / beneath"
    kept_indices: [5, 25, 31, 40, 55, 78, 89, 151],
  },
  {
    id: "starter-frank-2",
    slug: "frank-rain-saw-emotions",
    page_id: "frankenstein-1818",
    title_hint: "The Rain Saw My Emotions",
    ink_style: "charcoal",
    // "the rain / saw / my emotions / lustrous / eyes"
    kept_indices: [56, 57, 79, 102, 103, 157, 179],
  },
  {
    id: "starter-frank-3",
    slug: "frank-candle-infinite-care",
    page_id: "frankenstein-1818",
    title_hint: "Candle & Infinite Care",
    ink_style: "india-ink",
    // "I beheld / life / lay / candle / burnt / infinite / care"
    kept_indices: [9, 10, 29, 45, 65, 68, 115, 118],
  },
  {
    id: "starter-frank-4",
    slug: "frank-toils-already-beautiful",
    page_id: "frankenstein-1818",
    title_hint: "Can I Describe Beautiful",
    ink_style: "gold-leaf",
    // "my toils / already / out / can I describe / Beautiful!"
    kept_indices: [14, 15, 51, 69, 99, 100, 101, 137],
  },
  {
    id: "starter-frank-5",
    slug: "frank-dreary-spark-selected",
    page_id: "frankenstein-1818",
    title_hint: "I Selected Beautiful",
    ink_style: "charcoal",
    // "dreary / spark / against / the / eye / I / selected / beautiful"
    kept_indices: [4, 37, 60, 72, 83, 130, 132, 136],
  },
  {
    id: "starter-frank-6",
    slug: "frank-november-agony-limbs",
    page_id: "frankenstein-1818",
    title_hint: "November & the Panes",
    ink_style: "india-ink",
    // "November / amounted to agony / the panes / His limbs were / covered"
    kept_indices: [7, 21, 22, 23, 61, 62, 124, 125, 126, 144],
  },

  // === FOLIO 02: Moby-Dick (1851) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-moby-1",
    slug: "moby-no-money-in-soul",
    page_id: "moby-dick-1851",
    title_hint: "No Money on Shore",
    ink_style: "india-ink",
    // "Call me / no money / on shore / in my soul / ship"
    kept_indices: [0, 1, 14, 15, 25, 26, 74, 75, 76, 168],
  },
  {
    id: "starter-moby-2",
    slug: "moby-never-mind-sail",
    page_id: "moby-dick-1851",
    title_hint: "Drizzly Street",
    ink_style: "charcoal",
    // "never mind / I / would sail / damp drizzly / street"
    kept_indices: [6, 7, 27, 30, 31, 71, 72, 123],
  },
  {
    id: "starter-moby-3",
    slug: "moby-world-quietly-take",
    page_id: "moby-dick-1851",
    title_hint: "Growing Grim, Quietly Take",
    ink_style: "india-ink",
    // "world / It is / growing grim / from / stepping / I quietly take"
    kept_indices: [42, 43, 44, 62, 63, 118, 120, 163, 164, 165],
  },
  {
    id: "starter-moby-4",
    slug: "moby-purse-into-sea",
    page_id: "moby-dick-1851",
    title_hint: "Into the Sea",
    ink_style: "gold-leaf",
    // "having little / in my purse / I find / into the / sea"
    kept_indices: [11, 12, 16, 17, 18, 59, 60, 121, 122, 139],
  },
  {
    id: "starter-moby-5",
    slug: "moby-funeral-is-nothing",
    page_id: "moby-dick-1851",
    title_hint: "This Is Nothing",
    ink_style: "charcoal",
    // "I / see the / part / funeral I meet / This is / nothing"
    kept_indices: [29, 36, 37, 39, 93, 94, 95, 145, 146, 171],
  },
  {
    id: "starter-moby-6",
    slug: "moby-years-upon-sword",
    page_id: "moby-dick-1851",
    title_hint: "Upon His Sword",
    ink_style: "india-ink",
    // "years ago / myself / pausing / strong moral principle / upon his sword"
    kept_indices: [4, 5, 61, 82, 112, 113, 114, 160, 161, 162],
  },

  // === FOLIO 03: Pride and Prejudice (1813) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-pride-1",
    slug: "pride-truth-no-answer",
    page_id: "pride-prejudice-1813",
    title_hint: "Made No Answer",
    ink_style: "india-ink",
    // "truth / good fortune / feelings / in the minds / made no answer"
    kept_indices: [3, 14, 15, 27, 48, 49, 50, 119, 120, 121],
  },
  {
    id: "starter-pride-2",
    slug: "pride-single-told-me",
    page_id: "pride-prejudice-1813",
    title_hint: "Little Known",
    ink_style: "charcoal",
    // "a single man / little known / told me / I have no"
    kept_indices: [7, 8, 9, 24, 25, 112, 113, 142, 143, 144],
  },
  {
    id: "starter-pride-3",
    slug: "pride-rightful-cried-enough",
    page_id: "pride-prejudice-1813",
    title_hint: "Enough",
    ink_style: "gold-leaf",
    // "must be / wife / rightful property / cried his wife / enough"
    kept_indices: [16, 17, 22, 60, 61, 132, 133, 134, 152],
  },
  {
    id: "starter-pride-4",
    slug: "pride-dear-tell-me",
    page_id: "pride-prejudice-1813",
    title_hint: "Tell Me",
    ink_style: "india-ink",
    // "My dear / one day / Do you / want / know / tell me"
    kept_indices: [70, 71, 79, 80, 122, 123, 125, 127, 139, 140],
  },
  {
    id: "starter-pride-5",
    slug: "pride-neighbourhood-invitation",
    page_id: "pride-prejudice-1813",
    title_hint: "This Was Invitation",
    ink_style: "charcoal",
    // "the / entering a neighbourhood / been here / This was invitation"
    kept_indices: [26, 39, 40, 41, 108, 109, 149, 150, 151],
  },
  {
    id: "starter-pride-6",
    slug: "pride-families-north-england",
    page_id: "pride-prejudice-1813",
    title_hint: "Young North",
    ink_style: "india-ink",
    // "surrounding families / you heard / But / to hearing / young / north / England"
    kept_indices: [53, 54, 82, 83, 98, 146, 147, 168, 175, 177],
  },

  // === FOLIO 04: Leaves of Grass (1855) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-whitman-1",
    slug: "whitman-soul-never-forgotten",
    page_id: "leaves-of-grass-1855",
    title_hint: "Begin, Never Forgotten",
    ink_style: "gold-leaf",
    // "I celebrate myself / invite my soul / I / begin / never forgotten"
    kept_indices: [0, 1, 2, 27, 28, 29, 71, 79, 101, 102],
  },
  {
    id: "starter-whitman-2",
    slug: "whitman-atom-soil-woven",
    page_id: "leaves-of-grass-1855",
    title_hint: "Hopeful Green Woven",
    ink_style: "india-ink",
    // "atom belonging / to you / formed / this soil / hopeful green / woven"
    kept_indices: [15, 16, 22, 23, 50, 52, 53, 165, 166, 168],
  },
  {
    id: "starter-whitman-3",
    slug: "whitman-sing-death-energy",
    page_id: "leaves-of-grass-1855",
    title_hint: "Permit to Speak",
    ink_style: "charcoal",
    // "sing myself / summer grass / death / permit to speak / original energy"
    kept_indices: [4, 5, 41, 42, 85, 110, 111, 112, 120, 121],
  },
  {
    id: "starter-whitman-4",
    slug: "whitman-tongue-do-not-know",
    page_id: "leaves-of-grass-1855",
    title_hint: "Do Not Know",
    ink_style: "india-ink",
    // "My tongue / blood / this air / Nature without check / do not know"
    kept_indices: [43, 44, 49, 54, 55, 116, 117, 118, 143, 144, 145],
  },
  {
    id: "starter-whitman-5",
    slug: "whitman-lean-flag-disposition",
    page_id: "leaves-of-grass-1855",
    title_hint: "Hoping to Cease",
    ink_style: "gold-leaf",
    // "I / I lean / spear / hoping to cease / the flag / disposition"
    kept_indices: [24, 30, 31, 39, 80, 81, 82, 158, 159, 162],
  },
  {
    id: "starter-whitman-6",
    slug: "whitman-child-full-hands",
    page_id: "leaves-of-grass-1855",
    title_hint: "Full Hands",
    ink_style: "charcoal",
    // "born here / perfect health / A child said / full hands / guess"
    kept_indices: [56, 57, 77, 78, 122, 123, 124, 134, 135, 154],
  },

  // === FOLIO 05: Songs of Experience (1794) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-blake-1",
    slug: "blake-fire-dark-secret-love",
    page_id: "songs-of-experience-1794",
    title_hint: "Dark Secret Love",
    ink_style: "india-ink",
    // "Tyger / burning bright / fire / eyes / heart began / dark secret love"
    kept_indices: [0, 2, 3, 28, 31, 61, 62, 150, 151, 152],
  },
  {
    id: "starter-blake-2",
    slug: "blake-forests-stars-tears",
    page_id: "songs-of-experience-1794",
    title_hint: "Stars Threw Tears",
    ink_style: "gold-leaf",
    // "forests / the night / distant / skies / stars threw / heaven / tears"
    kept_indices: [6, 8, 9, 22, 25, 97, 98, 104, 107],
  },
  {
    id: "starter-blake-3",
    slug: "blake-wings-storm-destroy",
    page_id: "songs-of-experience-1794",
    title_hint: "Howling Storm",
    ink_style: "charcoal",
    // "immortal hand / wings / aspire / to beat / howling storm / life destroy"
    kept_indices: [11, 12, 34, 37, 63, 64, 138, 139, 155, 156],
  },
  {
    id: "starter-blake-4",
    slug: "blake-symmetry-invisible-worm",
    page_id: "songs-of-experience-1794",
    title_hint: "Hammer & Worm",
    ink_style: "india-ink",
    // "fearful symmetry / dare seize / hammer / furnace / brain / The invisible worm"
    kept_indices: [18, 19, 41, 42, 74, 80, 83, 128, 129, 130],
  },
  {
    id: "starter-blake-5",
    slug: "blake-burnt-crimson-joy",
    page_id: "songs-of-experience-1794",
    title_hint: "Crimson Joy",
    ink_style: "gold-leaf",
    // "burnt the / fire / twist / sinews / deadly terrors clasp / bed / crimson joy"
    kept_indices: [26, 27, 44, 52, 54, 92, 93, 94, 144, 146, 147],
  },
  {
    id: "starter-blake-6",
    slug: "blake-spears-smile-sick",
    page_id: "songs-of-experience-1794",
    title_hint: "Thou Art Sick",
    ink_style: "charcoal",
    // "when thy / spears / watered / smile / made the Lamb / thou art sick"
    kept_indices: [59, 60, 101, 103, 110, 118, 119, 120, 125, 126, 127],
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
