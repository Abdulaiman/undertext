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
 * 30 Hand-Crafted, Meaningful, Complete-Sentence Erasure Poems (6 per folio).
 * Honestly badged in UI as "Starter Anthology" (curated by the creator to seed negative space).
 * Rules enforced by `npm run test:math`:
 *   - 100% pairwise disjoint (`0` shared word positions) per folio
 *   - Complete, immediately understandable thoughts (`word_count_kept >= 7`, `maxConsecutive <= 4`)
 *   - Full-page weaving (`lastIdx - firstIdx >= 55`) so X-Ray braids poems through the same sentences
 */
const RAW_STARTERS: RawStarterSpec[] = [
  // === FOLIO 01: Frankenstein (1818) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-frank-1",
    slug: "frank-one-in-the-morning",
    page_id: "frankenstein-1818",
    title_hint: "One in the Morning",
    ink_style: "india-ink",
    // "one in the morning / my candle was burnt out / and I scarcely covered the work"
    kept_indices: [52, 53, 54, 55, 64, 65, 66, 68, 69, 129, 130, 143, 144, 145, 146],
  },
  {
    id: "starter-frank-2",
    slug: "frank-collected-life-care",
    page_id: "frankenstein-1818",
    title_hint: "Infinite Care",
    ink_style: "charcoal",
    // "on a dreary night / I collected life around me / with infinite care"
    kept_indices: [2, 3, 4, 5, 24, 25, 29, 30, 31, 113, 115, 118],
  },
  {
    id: "starter-frank-3",
    slug: "frank-describe-this-catastrophe",
    page_id: "frankenstein-1818",
    title_hint: "This Catastrophe",
    ink_style: "india-ink",
    // "I beheld my toils / How can I describe this catastrophe / I endeavoured to form?"
    kept_indices: [9, 10, 14, 15, 98, 99, 100, 101, 105, 106, 119, 121, 122, 123],
  },
  {
    id: "starter-frank-4",
    slug: "frank-rain-against-panes",
    page_id: "frankenstein-1818",
    title_hint: "Rain Against the Panes",
    ink_style: "gold-leaf",
    // "the rain pattered against the panes / I saw my emotions / with watery eyes"
    kept_indices: [56, 57, 58, 60, 61, 62, 78, 79, 102, 103, 176, 178, 179],
  },
  {
    id: "starter-frank-5",
    slug: "frank-spark-at-my-feet",
    page_id: "frankenstein-1818",
    title_hint: "A Spark at My Feet",
    ink_style: "charcoal",
    // "a spark of being / lay at my feet / Beautiful! / Great God!"
    kept_indices: [36, 37, 38, 39, 45, 46, 47, 48, 137, 138, 139],
  },
  {
    id: "starter-frank-6",
    slug: "frank-november-horrid-contrast",
    page_id: "frankenstein-1818",
    title_hint: "Lustrous Contrast",
    ink_style: "india-ink",
    // "It was November / his hair was lustrous black / but only formed a horrid contrast"
    kept_indices: [0, 1, 7, 152, 153, 154, 157, 158, 167, 170, 171, 172, 174, 175],
  },

  // === FOLIO 02: Moby-Dick (1851) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-moby-1",
    slug: "moby-take-to-the-ship",
    page_id: "moby-dick-1851",
    title_hint: "Take to the Ship",
    ink_style: "india-ink",
    // "no money and nothing to interest me / I take to the ship"
    kept_indices: [14, 15, 19, 20, 22, 23, 24, 163, 165, 166, 167, 168],
  },
  {
    id: "starter-moby-2",
    slug: "moby-knocking-hats-off",
    page_id: "moby-dick-1851",
    title_hint: "Knocking Hats Off",
    ink_style: "charcoal",
    // "I find myself grim / it requires a strong principle to prevent / knocking people's hats off"
    kept_indices: [59, 60, 61, 63, 109, 110, 111, 112, 114, 115, 116, 126, 127, 128, 129],
  },
  {
    id: "starter-moby-3",
    slug: "moby-november-in-my-soul",
    page_id: "moby-dick-1851",
    title_hint: "November in My Soul",
    ink_style: "india-ink",
    // "it is November in my soul / I get to sea soon as I can"
    kept_indices: [68, 69, 73, 74, 75, 76, 131, 137, 138, 139, 141, 142, 143, 144],
  },
  {
    id: "starter-moby-4",
    slug: "moby-call-me-never-mind",
    page_id: "moby-dick-1851",
    title_hint: "Call Me, Never Mind",
    ink_style: "gold-leaf",
    // "Call me never mind / I find myself pausing / stepping into the street"
    kept_indices: [0, 1, 6, 7, 78, 79, 80, 82, 120, 121, 122, 123],
  },
  {
    id: "starter-moby-5",
    slug: "moby-in-my-purse",
    page_id: "moby-dick-1851",
    title_hint: "In My Purse",
    ink_style: "charcoal",
    // "in my purse / I have nothing surprising"
    kept_indices: [16, 17, 18, 47, 48, 171, 172],
  },
  {
    id: "starter-moby-6",
    slug: "moby-every-funeral-quietly",
    page_id: "moby-dick-1851",
    title_hint: "Every Funeral Quietly",
    ink_style: "india-ink",
    // "It is a way of driving off / every funeral I meet / quietly"
    kept_indices: [43, 44, 45, 46, 49, 50, 51, 92, 93, 94, 95, 164],
  },

  // === FOLIO 03: Pride and Prejudice (1813) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-pride-1",
    slug: "pride-made-no-answer",
    page_id: "pride-prejudice-1813",
    title_hint: "Made No Answer",
    ink_style: "india-ink",
    // "a single man of good fortune / he made no answer"
    kept_indices: [7, 8, 9, 12, 14, 15, 95, 119, 120, 121],
  },
  {
    id: "starter-pride-2",
    slug: "pride-no-objection",
    page_id: "pride-prejudice-1813",
    title_hint: "No Objection",
    ink_style: "charcoal",
    // "My dear you / want to tell me / I have no objection"
    kept_indices: [70, 71, 82, 137, 138, 139, 140, 142, 143, 144, 145],
  },
  {
    id: "starter-pride-3",
    slug: "pride-rightful-property",
    page_id: "pride-prejudice-1813",
    title_hint: "Rightful Property",
    ink_style: "gold-leaf",
    // "such a man / he is considered rightful property / cried his wife"
    kept_indices: [31, 32, 33, 56, 57, 58, 60, 61, 132, 133, 134],
  },
  {
    id: "starter-pride-4",
    slug: "pride-neighbours-must-know",
    page_id: "pride-prejudice-1813",
    title_hint: "The Neighbours Must Know",
    ink_style: "india-ink",
    // "on his entering a neighbourhood / the surrounding families / must know"
    kept_indices: [36, 37, 39, 40, 41, 52, 53, 54, 157, 158],
  },
  {
    id: "starter-pride-5",
    slug: "pride-invitation-enough",
    page_id: "pride-prejudice-1813",
    title_hint: "Invitation Enough",
    ink_style: "charcoal",
    // "one day / she told me about it / This was invitation enough"
    kept_indices: [79, 80, 111, 112, 113, 115, 116, 149, 150, 151, 152],
  },
  {
    id: "starter-pride-6",
    slug: "pride-young-man-england",
    page_id: "pride-prejudice-1813",
    title_hint: "Young Man from England",
    ink_style: "india-ink",
    // "the lady is / taken by a young man from England"
    kept_indices: [59, 76, 87, 130, 166, 167, 168, 169, 173, 177],
  },

  // === FOLIO 04: Leaves of Grass (1855) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-whitman-1",
    slug: "whitman-what-is-grass",
    page_id: "leaves-of-grass-1855",
    title_hint: "What Is Grass?",
    ink_style: "gold-leaf",
    // "a child said What is grass? / I do not know"
    kept_indices: [38, 123, 124, 125, 126, 128, 142, 143, 144, 145],
  },
  {
    id: "starter-whitman-2",
    slug: "whitman-every-atom-belongs",
    page_id: "leaves-of-grass-1855",
    title_hint: "Every Atom Belongs to You",
    ink_style: "india-ink",
    // "every atom belongs to you / formed from this soil / out of hopeful green woven"
    kept_indices: [14, 15, 21, 22, 23, 50, 51, 52, 53, 163, 164, 165, 166, 168],
  },
  {
    id: "starter-whitman-3",
    slug: "whitman-now-begin",
    page_id: "leaves-of-grass-1855",
    title_hint: "Begin Again",
    ink_style: "charcoal",
    // "I celebrate myself / I now begin / retiring back a while / but never forgotten"
    kept_indices: [0, 1, 2, 71, 72, 79, 91, 92, 93, 94, 100, 101, 102],
  },
  {
    id: "starter-whitman-4",
    slug: "whitman-summer-disposition",
    page_id: "leaves-of-grass-1855",
    title_hint: "My Disposition",
    ink_style: "india-ink",
    // "I lean at ease observing summer grass / it is my disposition"
    kept_indices: [30, 31, 34, 36, 37, 41, 42, 147, 148, 161, 162],
  },
  {
    id: "starter-whitman-5",
    slug: "whitman-speak-without-check",
    page_id: "leaves-of-grass-1855",
    title_hint: "Speak Without Check",
    ink_style: "gold-leaf",
    // "I assume you shall / speak at every hazard / without check"
    kept_indices: [8, 9, 10, 11, 112, 113, 114, 115, 117, 118],
  },
  {
    id: "starter-whitman-6",
    slug: "whitman-with-full-hands",
    page_id: "leaves-of-grass-1855",
    title_hint: "With Full Hands",
    ink_style: "charcoal",
    // "born here of parents / the same / I harbor good / with full hands"
    kept_indices: [56, 57, 58, 59, 64, 65, 103, 104, 106, 133, 134, 135],
  },

  // === FOLIO 05: Songs of Experience (1794) — 6 weaving disjoint erasure poems ===
  {
    id: "starter-blake-1",
    slug: "blake-did-he-smile",
    page_id: "songs-of-experience-1794",
    title_hint: "Did He Smile?",
    ink_style: "india-ink",
    // "burning bright / in the night / did he smile to see?"
    kept_indices: [2, 3, 4, 8, 9, 108, 109, 110, 113, 114],
  },
  {
    id: "starter-blake-2",
    slug: "blake-seize-the-fire",
    page_id: "songs-of-experience-1794",
    title_hint: "Seize the Fire",
    ink_style: "gold-leaf",
    // "dare he seize the fire? / the stars threw down / their tears"
    kept_indices: [35, 36, 42, 43, 44, 96, 97, 98, 99, 106, 107],
  },
  {
    id: "starter-blake-3",
    slug: "blake-heart-in-the-storm",
    page_id: "songs-of-experience-1794",
    title_hint: "In the Howling Storm",
    ink_style: "charcoal",
    // "the heart began to beat / in the howling storm"
    kept_indices: [53, 61, 62, 63, 64, 136, 137, 138, 139],
  },
  {
    id: "starter-blake-4",
    slug: "blake-flies-in-the-night",
    page_id: "songs-of-experience-1794",
    title_hint: "Flies in the Night",
    ink_style: "india-ink",
    // "In distant skies / burnt the fire / The invisible worm / flies in the night"
    kept_indices: [20, 22, 25, 26, 27, 28, 128, 129, 130, 132, 133, 134, 135],
  },
  {
    id: "starter-blake-5",
    slug: "blake-crimson-joy",
    page_id: "songs-of-experience-1794",
    title_hint: "Crimson Joy",
    ink_style: "gold-leaf",
    // "the immortal hand / has found crimson joy"
    kept_indices: [5, 11, 12, 140, 141, 146, 147],
  },
  {
    id: "starter-blake-6",
    slug: "blake-dark-secret-love",
    page_id: "songs-of-experience-1794",
    title_hint: "Dark Secret Love",
    ink_style: "charcoal",
    // "what could frame fearful symmetry? / dark secret love"
    kept_indices: [10, 15, 16, 18, 19, 150, 151, 152],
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
