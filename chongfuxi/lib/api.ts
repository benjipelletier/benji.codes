// What /api/chongfuxi sends and takes, shared by the routes and the screens.

import type { ReviveCategory } from "./revive";
import type { Definition } from "./dict";
import type { CardKind, Grade } from "./schedule";
import type { Band, BookLevel, BookMode, BookSentence, MarkTier } from "./books";

export interface Viewer {
  /** The deployment has a database and an owner. */
  configured: boolean;
  /** Signed in as the owner. Everyone else reads and changes nothing. */
  isOwner: boolean;
  email: string | null;
}

/** The habit of adding words (habit.ts): the daily goal, today, the streak, and words worth adding next. */
export interface HabitView {
  goal: number;
  /** Words added today, however they came in, less any undone. */
  today: number;
  /** Days in a row that met the goal, today counted once met. */
  streak: number;
  /** Words added each study day of the last twelve weeks, oldest first, today last. */
  days: number[];
  /** The words added in those days, still in the deck, newest first: `back` is the day they count on (0 today). */
  added: Array<{ word: string; back: number; source: string; pinyin: string | null; gloss: string | null }>;
}

/** The kinds a daily max applies to: first-time Read cards, first-time Recall cards, new sentences. */
export type DailyKind = "read" | "recall" | "sentence";
export type DailyMax = Record<DailyKind, number | null>;

export interface Summary {
  viewer: Viewer;
  /** Words in the deck: the ones with cards, which are the ones that count as known. */
  words: number;
  /** Distinct Chinese characters across the deck's words. */
  characters: number;
  /** Cards about words: a Read card for each, and a Recall card for those that have opened one. */
  wordCards: number;
  recallCards: number;
  names: number;
  sentences: number;
  /** Unlocked sentences. Each has a sentence card. */
  readable: number;
  /** Locked sentences one word short, and those further off. Together: every locked sentence. */
  oneAway: number;
  locked: number;
  /** Words with a card due before the study day ends, not counting a word already seen today. */
  dueWords: number;
  /** The same, by kind of card. A word with both due is in both, and shown once. */
  dueRead: number;
  dueRecall: number;
  /** Recall cards never answered that are due but held for later days by the daily max. */
  recallWaiting: number;
  /** The same for Read cards (through Learn, their first answer still to come). */
  readWaiting: number;
  /** New sentences today may still take: the pool, or the room left under the daily max. */
  newSentencesToday: number;
  /** The owner's daily max of first-time cards per kind (null: no limit), set on Today. */
  dailyMax: DailyMax;
  /** First-time cards of each kind answered today, against the max. */
  firstToday: Record<DailyKind, number>;
  /** First-time cards of each kind there are in all: Read and Recall due and never answered, sentences readable and never read. */
  firstWaiting: Record<DailyKind, number>;
  dueSentences: number;
  /** Readable sentences not yet seen here: the pool new sentences come from, with no daily limit. */
  newSentences: number;
  retired: number;
  flagged: number;
  answeredToday: number;
  /** Answers given on the study day before this one. */
  answeredYesterday: number;
  /** Cards whose due date fell inside today, as opposed to being carried over from before. */
  cameDueToday: number;
  /**
   * Cards that join the queue tomorrow: those falling due then, and those held
   * back today because another card of the same word was answered.
   */
  dueTomorrow: number;
  /** New words waiting for Learn before they join the review. */
  toLearn: number;
  /** The Learn steps those words have still to take, for the time a session would take. */
  learnSteps: number;
  /**
   * The owner's pace: typical seconds a card of each kind takes in a session
   * (the median gap between answers, last PACE_DAYS days), for the time a
   * session would take. Null for a kind with too few answers to say.
   */
  pace: { read: number | null; produce: number | null; sentence: number | null };
}

export interface WordInfo {
  word: string;
  /** Numbered pinyin, "@" between syllables; null when nothing reliable is known. */
  pinyin: string | null;
  defs: Definition[];
  /** Meanings split off to be scheduled on their own. */
  split: Array<{ id: number; gloss: string }>;
  /** Its HSK levels, old and 3.0 ("5", "7-9"); null where it isn't in that one. */
  hsk: { old: string | null; v3: string | null };
  /** It is one of the chengyu 龙库 plays (app/api/chongfuxi/longku.ts). */
  longku: boolean;
}

export interface SentenceInfo {
  id: number;
  zh: string;
  en: string | null;
  /** Its words in order. */
  words: string[];
  /**
   * Each word's reading (numbered, "@" between syllables) and a short
   * meaning, for when it is tapped; null where there is none
   * (lib/readings.ts). Sent with a review card's sentence only.
   */
  looks?: Array<{ p: string; gloss: string | null } | null>;
  /** The decks it came from. */
  sources: string[];
}

/** How a word in an analysed text stands: read with ease, still being learnt, or not known. */
export type WordStanding = "known" | "learning" | "unknown";

/** A piece of an analysed sentence: a word (with how it stands), or what lies between words. */
export interface TextToken {
  t: string;
  /** Set on a word. */
  k?: WordStanding;
}

/** A word in an analysed text not known yet, and what learning it would do for the text. */
export interface TextUnknown {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  hsk: WordInfo["hsk"];
  /** Times it stands in the way in the text. */
  count: number;
  /** Sentences it is the only thing missing from. */
  unlocks: number;
  /** In a Pleco word list (not learnt); else only in the dictionary, or neither. */
  listed: boolean;
  /** A dictionary headword or a word with a row: something the deck can take. */
  addable: boolean;
}

/** A text analysed against the corpus (app/api/chongfuxi/analyse.ts). */
export interface TextAnalysis {
  /** In the history, when kept (the owner's); null for a visitor's. */
  id: number | null;
  kind: "paste" | "web" | "youtube";
  title: string | null;
  url: string | null;
  at: number;
  /** The source name its sentences were added under, if they were. */
  savedAs: string | null;
  /** Word occurrences (Han words), and distinct words; how many of each are known. */
  words: { total: number; known: number; unique: number; uniqueKnown: number; learning: number };
  sentences: { total: number; readable: number; oneAway: number };
  /** The text in order: paragraphs of sentences of tokens. */
  paragraphs: TextToken[][][];
  /** Most useful first: how often it stands in the way, and what it alone would unlock. */
  unknown: TextUnknown[];
  /** Distinct words by HSK 3.0 level ("1" … "7-9", "none"), and how many are known. */
  hsk: Array<{ level: string; words: number; known: number }>;
  /** Each word's reading and short meaning, for a tap. */
  looks: Record<string, { p: string; gloss: string | null } | null>;
}

/** A text in the history. */
export interface TextListed {
  id: number;
  kind: TextAnalysis["kind"];
  title: string | null;
  url: string | null;
  at: number;
  chars: number;
  savedAs: string | null;
}

/** One day on Today's strip: cards reviewed (before today) or falling due (after), by kind; Learn steps taken. */
export interface DayBar {
  /** The study day, YYYY-MM-DD. */
  day: string;
  read: number;
  recall: number;
  sentence: number;
  learn: number;
}

/** The days either side of today (app/api/chongfuxi/days.ts). */
export interface Days {
  /** Reviewed, oldest first, ending yesterday. */
  past: DayBar[];
  /** Reviewed so far today. */
  today: DayBar;
  /** Falling due, from tomorrow. */
  ahead: DayBar[];
  /** Days in a row with an answer, today counted once it has one. */
  streak: number;
  /** Cards answered a day, over the last seven. */
  weekAverage: number;
}

/** A new word to learn, with the sentences that teach it (app/api/chongfuxi/learn.ts). */
export interface LearnWord {
  /** Its Read card. */
  card: number;
  word: string;
  /** Where it is on the ladder: the next step to take; null before it is met. */
  step: LearnStep | null;
  pinyin: string | null;
  /** The first few senses of its main definition. */
  senses: string[];
  hsk: WordInfo["hsk"];
  longku: boolean;
  /** Sentences to teach it with, best first. */
  sentences: LearnSentence[];
}

export interface LearnSentence extends SentenceInfo {
  /** With the word blanked, where a gap doesn't give it away: for the cloze. */
  blanked: string | null;
  /** The one word in it not known yet, shown with its meaning; null when every word is known. */
  unknown: string | null;
}

/** The steps of Learn, in order: meet the word, read it in context, fill the gap, the word alone. */
export type LearnStep = "meet" | "context" | "cloze" | "word";

/** A step taken in Learn: saved as it is taken, never counted as an answer. */
export interface LearnStepDone {
  /** Made on the device: a step sent twice is logged once. */
  id: string;
  card: number;
  word: string;
  step: LearnStep;
  sentence: number | null;
  /** "known": the owner already knows it, and took it off the ladder (Learn's 会 tile). */
  grade: Grade | "seen" | "known";
  /** The step it goes on to; null when this one learned it. */
  next: LearnStep | null;
}

/** How a card has gone so far: in Pleco before it came here, then here. Oldest first. */
export interface CardHistory {
  /** Pleco's own record, which has the order of the answers but not their dates. */
  pleco: Grade[];
  here: Grade[];
  /** When it was last answered, in ms, and where. Null if never. */
  lastAt: number | null;
  lastIn: "pleco" | "here" | null;
}

export interface SessionCard {
  id: number;
  kind: CardKind;
  history: CardHistory;
  /** The owner's note on this card, shown on its front. */
  note: string | null;
  /** Word cards. */
  word?: WordInfo;
  /** When the card is for one split-off meaning rather than the word as a whole. */
  meaning?: { id: number; gloss: string } | null;
  /** The sentence itself, or the one a word is shown in; null when there is none to show. */
  sentence: SentenceInfo | null;
  /** Produce: other deck words with the same meaning, to grade yourself fairly. */
  alternatives?: string[];
  /**
   * Recall only: deck words the English could also mean, named on the front
   * ("not 面临") so the answer is narrowed without being given away: words
   * said instead before, then near-synonyms.
   */
  notThese?: string[];
  /** Recall only: more near-synonyms, offered under "I said another word" on the back. */
  mightSay?: string[];
  /** Days until it would come back for each answer. */
  intervals: Record<Grade, number>;
  /** Never answered here or in Pleco. */
  isNew: boolean;
  /** Sentences: clean reads so far, and whether a clean read now would retire it. */
  cleanReads?: number;
  wouldRetire?: boolean;
  /** Why the queue dealt it, for Settings › Algorithm. */
  why?: QueueWhy;
  /** Word cards of a rescued word still recovering: the rescue's memory hook, shown on the back. */
  hook?: string | null;
  /** Word cards: Muse's answers to notes about this word (written after a Forgot on it, or naming it), newest first, until it is got right twice in a row after them (notes.ts). */
  answered?: CardNoteAnswer[];
  /** Recall: the senses the owner chose for this card to ask with, instead of the automatic ones; null when not chosen. */
  prompt?: string[] | null;
  /** Word cards of a word in a synonym group already compared: each word's core, this one first (synonyms.ts). */
  contrast?: { key: string; items: Array<{ zh: string; core: string }> } | null;
}

/** A word that needs reviving (its latest result was wrong), with why: lib/revive.ts. */
export interface StuckWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  category: ReviveCategory;
  /** The pattern that placed it, in a few words ("Recall wrong 2 of its last 3; Read fine"). */
  why: string;
  /** For "mixed": the word it is mixed up with. */
  partner: string | null;
  /** Wrong results in a row now; wrong results in all; sentences it tripped lately. */
  streak: number;
  missed: number;
  tripped: number;
  /** No rescue yet, one made and not yet worked through, one worked through, or one older than the latest miss. */
  rescue: "none" | "ready" | "done" | "stale";
}

/** A node of a kit's tree: a run of the word's characters (from, to, by position) and what they mean together. */
export interface RescueTreeNode {
  from: number;
  to: number;
  text: string;
}

/** A sentence the owner wrote with a kit's word, graded by the model. */
export interface RescueAttempt {
  /** As written. */
  zh: string;
  grade: "correct" | "almost" | "wrong";
  /** As a native speaker would write it (the same when correct). */
  fixed: string;
  /** What is wrong and why, or what makes the word fit. */
  why: string;
  en: string;
  at: number;
}

/** A sentence showing a stuck word: one of the owner's, or a new, plain one. */
export interface RescueSentence {
  zh: string;
  en: string | null;
  /** What the word does there. */
  note: string;
  /** The owner's sentence's id, or null for a new one. */
  id: number | null;
}

/** A word a stuck word is mixed up with (or could be), and how to tell them apart. */
export interface RescueContrast {
  zh: string;
  pinyin: string;
  difference: string;
  /** Two sentences as alike as can be, one with each word, or null. */
  pair: { mine: { zh: string; en: string }; theirs: { zh: string; en: string } } | null;
}

/** A word on the Learn ladder now, for Memory kits' New words. */
export interface KitNewWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  /** Its next Learn step, or null when it hasn't been met yet. */
  step: string | null;
  /** Whether it has a kit: none yet, made, or of an older shape. */
  kit: "none" | "done" | "stale";
}

/** Two paragraphs the model wrote around the stuck words, to meet them all in one story. */
export interface StuckStory {
  /** The study day it is for (YYYY-MM-DD), Muse writing one each morning. */
  day: string;
  at: number;
  /** Who wrote it: "Muse", or the model it named. */
  model: string;
  title: string;
  paragraphs: Array<{ zh: string; en: string }>;
  /** The words it was written for (stuck, new, due), and those of them it leaves out. */
  words: string[];
  missing: string[];
  /** Whether it is today's: an older one is shown until Muse writes the next. */
  today: boolean;
}

/** What the model made for a stuck word, from everything known about it: its memory kit. */
export interface Rescue {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  at: number;
  model: string;
  /** How its characters add up to its meaning, each in brackets: on the back of its cards. */
  hook: string;
  /**
   * The characters as an upside-down tree: the first layer each character's
   * meaning here, each later layer joining runs into a more natural phrase,
   * the last one English sentence for the whole word.
   */
  tree: RescueTreeNode[][];
  sentences: RescueSentence[];
  contrasts: RescueContrast[];
  /** The owner's own sentences with the word, as graded by the model, newest first. */
  attempts: RescueAttempt[];
  /** What it was made from. */
  evidence: { missed: number; tripped: number; notes: number; lookups: number };
  doneAt: number | null;
  /** A miss came after it was made, or it is of an older shape: it can be made again. */
  stale: boolean;
  /** Of an older shape (RESCUE_VERSION): opening it makes it again. */
  outdated: boolean;
}

/** Settings › Algorithm: the queue's output right now. */
export interface QueueNow {
  /** The cards a session started now would deal first, in order, each with why. */
  next: SessionCard[];
  /** Word cards due today held back because another card of the same word was answered today. */
  heldBack: number;
  /** Due word cards by the odds they'd be remembered now: the line they wait in, weakest first. */
  odds: Array<{ label: string; count: number }>;
}

/** Which of the queue's three lines a card came from, and what put it where it was in that line. */
export type QueueWhy =
  /** A due word card: the odds it would be remembered now (null: never answered), lowest first. */
  | { line: "word"; odds: number | null; overdueDays: number }
  /** A due sentence card: oldest due first. */
  | { line: "sentence"; overdueDays: number; cleanReads: number }
  /**
   * A new sentence: one a word just unlocked, else the one for the deck word
   * that most needs it ("due" today or just forgotten, else "weak", "learn"
   * still waiting for Learn).
   */
  | { line: "new"; unlockedBy: string | null; forWord: string | null; need: "due" | "weak" | "learn" | null };

/** One deck word on the Words wall: just enough to place it, colour it and find it. */
export interface WordTile {
  word: string;
  /** Numbered pinyin, "@" between syllables. */
  pinyin: string | null;
  /** The first sense, cut short, for finding a word by meaning. */
  gloss: string | null;
  /** Its Read card: FSRS stability in days, when it is due (ms), answers and Forgots here, difficulty. */
  stability: number;
  due: number;
  answered: number;
  forgotHere: number;
  difficulty: number;
  /** Its Recall card has opened. */
  recall: boolean;
  hsk: { old: string | null; v3: string | null };
  /** In 龙库. */
  longku: boolean;
  /** Suspended: still in the deck, its cards kept but not dealt, its sentences locked (app/api/chongfuxi/suspended.ts). */
  suspended: boolean;
}

/** Everything about one word, for its sheet on the Words page. */
export interface WordDetail {
  word: string;
  pinyin: string | null;
  defs: Definition[];
  hsk: { old: string | null; v3: string | null };
  /** In 龙库. */
  longku: boolean;
  /** Suspended: its cards kept but not dealt, its sentences locked, until brought back. */
  suspended: boolean;
  /** Its cards: Read, Recall, and any split-off meanings. */
  cards: Array<{
    kind: CardKind;
    meaning: string | null;
    note: string | null;
    isNew: boolean;
    due: number;
    stability: number;
    difficulty: number;
    /** The odds it would be remembered now, 0 to 1; null if never answered. */
    odds: number | null;
    /** Answers here, and how many of them were Forgot (Pleco's misses aren't counted). */
    answered: number;
    forgotHere: number;
    history: CardHistory;
  }>;
  /** Pleco's record of the word, from before it came here. */
  pleco: { score: number; correct: number; incorrect: number; first: number | null; last: number | null } | null;
  /** Times it has been read in a sentence here. */
  exposures: number;
  sentences: {
    readable: number;
    oneAway: number;
    locked: number;
    /** The best few readable ones, as a word card would choose them. */
    best: SentenceInfo[];
  };
}

/** A sentence a word is in, on its page: where it stands and what its card has done. */
export interface WordPageSentence extends SentenceInfo {
  status: "readable" | "oneAway" | "locked";
  /** The words keeping it locked. */
  blockers: string[];
  /** Its sentence card, once it has one. */
  card: { answered: number; cleanReads: number; retired: boolean } | null;
}

/**
 * A word's page: everything about how it lives in the owner's corpus, on top
 * of its sheet (WordDetail): every answer for the chart, every sentence it is
 * in, where it tripped a sentence, what was looked up about it, how it came
 * in, its Learn steps, and the words around it.
 */
export interface WordPage extends WordDetail {
  /** In the deck, on a list only (a candidate), or a name; the page offers to add any but a deck word. */
  status: "deck" | "listed" | "name";
  lists: string[];
  /** How it came into the deck: each addition that brought it (a sync, a list, Look up, 龙库). */
  origin: Array<{ source: string; at: number; undone: boolean }>;
  /** Every answer on its word cards, oldest first: the chart's points. */
  answers: Array<{ kind: CardKind; meaning: string | null; at: number; grade: Grade }>;
  /** What was written after a Forgot on its cards ("what tripped you up?"). */
  notes: Array<{ kind: CardKind; at: number; comment: string }>;
  /** Notes about it (on its cards, a sentence it tripped, naming it, or answered as its partner), with Muse's answers (notes.ts). */
  noteEntries: NoteEntry[];
  /** Its sentences, a panel at a time: the first panel with any, and its first rows; more with `word/page?status=&sentences=<offset>`. */
  sentencesAll: { total: number; status: WordPageSentence["status"]; rows: WordPageSentence[] };
  /** Sentence cards forgotten with this word tapped as the trouble. */
  tripped: Array<{ id: number; zh: string; en: string | null; at: number; comment: string | null }>;
  /** Lookups about it: asked from its cards, or naming it. */
  lookups: Array<{ query: string; kind: string | null; at: number; via: "review" | "learn" | null; step: string | null; verdict: string | null }>;
  /** Its Learn: when it was through, and each session's steps and misses. */
  learn: { learnedAt: number | null; sessions: Array<{ at: number; steps: number; misses: number; known: boolean }> };
  /** Sentences that became readable when it joined, and those it alone keeps locked. */
  unlocked: { count: number; examples: Array<{ zh: string; en: string | null }> };
  holdsBack: number;
  /** Deck words with it inside (老师 for 师), and deck words sharing a meaning. */
  compounds: string[];
  sameMeaning: string[];
}

/** A batch of words that joined the deck together, as the new-words screen shows it. */
export interface Addition {
  id: number;
  at: number;
  /** Where they came from: "anki". */
  source: string;
  seen: boolean;
  undone: boolean;
  words: Array<{
    word: string;
    pinyin: string | null;
    gloss: string | null;
    hsk: { old: string | null; v3: string | null };
    /** In 龙库. */
    longku: boolean;
    /** What it was before: not in the corpus, on a list, or a name. */
    was: "listed" | "name" | null;
    /** Readable sentences it is in, now. */
    readable: number;
  }>;
  /** Sentences these words made readable, and a few of them. */
  unlocked: number;
  examples: Array<{ zh: string; en: string | null; by: string | null }>;
  /** Words in the deck now. */
  deck: number;
  /** Words whose cards have been answered since: while there are any, it can't be undone. */
  answered: string[];
}

/** One Anki sync, for the log on the Import page: what came, and what it did to the corpus. */
export interface AnkiSync {
  id: number;
  at: number;
  /** The client's own version string: "26.05,e64c6b1a,android". */
  client: string | null;
  bytes: number;
  /** Notes in the collection, and how many the server hadn't had before. */
  notes: number;
  newNotes: number;
  error: string | null;
  /** The addition it made, if it brought words not in the deck; whether that was undone. */
  additionId: number | null;
  undone: boolean;
  /** Its new notes have been turned into words (just after the sync). */
  processed: boolean;
  wordsAdded: number;
  known: number;
  unreadable: number;
  unlocked: number;
  /** The owner has seen its page; a new sync's page opens by itself once. */
  seen: boolean;
}

/** One sync in full, for its page: the sync, each note it handled, and the addition it made. */
export interface AnkiSyncDetail {
  sync: AnkiSync;
  /** Notes this sync's processing looked at, with what became of each. */
  notes: Array<{ word: string | null; outcome: "added" | "known" | "unreadable" | "undone" | "removed"; text: string }>;
  addition: Addition | null;
}

/** A Read card as Fast review shows it: the word alone, and what each answer would do. */
export interface FastCard {
  id: number;
  word: string;
  pinyin: string | null;
  /** The first sense or two, to show once it is marked forgotten. */
  gloss: string | null;
  /** Days it would wait after each answer, and has been waiting; null for a new card. */
  intervals: Record<Grade, number>;
  was: number | null;
  /** Got it would open its Recall card. */
  opensRecall: boolean;
}

export interface ReviewInput {
  /** Made on the device; sending it twice records it once. */
  id: string;
  cardId: number;
  grade: Grade;
  at: number;
  day: string;
  cutoff: number;
  session: string;
  ms?: number;
  revealMs?: number;
  /** The sentence that was on screen. */
  sentenceId?: number | null;
  /** After forgetting a sentence: the words that were the trouble. */
  tapped?: string[];
  /** After a Forgot: what went wrong, in the owner's words. */
  comment?: string;
  /** For the stats: the device's timezone, its offset from UTC in minutes, and what kind of device. */
  tz?: string;
  utcOffset?: number;
  device?: string;
  /** How far into the session the card came, from 1. */
  position?: number;
  /**
   * When it was sent, by the device's clock, set as it leaves. With `at` it
   * says how long the answer waited on the device (offline, say), whatever
   * that clock is set to.
   */
  sentAt?: number;
}

/** What a session takes in. All on is everything due. */
export interface SessionKinds {
  /** Read cards: the word, to recognise. */
  read: boolean;
  /** Recall cards: the meaning, to produce the word. */
  recall: boolean;
  /** Sentence cards, new ones included. */
  sentences: boolean;
  /** New words' Learn steps, one every fifth card. */
  learn: boolean;
}

export interface DayStats {
  /** YYYY-MM-DD, the study day. */
  day: string;
  good: number;
  forgot: number;
  /** Time spent answering, in ms. */
  ms: number;
  words: number;
  sentences: number;
}

export interface Maturity {
  /** Never answered anywhere. */
  fresh: number;
  /** Stability under three weeks. */
  young: number;
  mature: number;
  /** Sentences only: done with. */
  retired: number;
}

export interface Stats {
  /** Study days with reviews, oldest first, a year back. */
  days: DayStats[];
  /** Every study day that had a review, ever, for streaks. */
  studied: string[];
  totalReviews: number;
  /** Cards coming due on each of the next days: index 0 is tomorrow. */
  forecast: Array<{ words: number; sentences: number }>;
  /** Due now, overdue included. */
  dueNow: { words: number; sentences: number };
  retention: Array<{ kind: CardKind; recent: { good: number; total: number }; all: { good: number; total: number } }>;
  maturity: Record<CardKind, Maturity>;
  /** Word cards by how long they would be remembered: upper bounds in days, and how many fall under each. */
  stability: Array<{ upTo: number | null; label: string; cards: number }>;
  /** Answers by local hour of the day, 0 to 23. */
  hours: Array<{ hour: number; good: number; total: number }>;
  /** Words forgotten most here. */
  hardest: Array<{ word: string; forgot: number; total: number }>;
  /**
   * What is known of the reviewing done in Pleco. Pleco keeps only the first
   * and last date each card was reviewed, so a day's count is the cards first
   * or last reviewed that day: a floor, not the true number.
   */
  pleco: { days: Array<{ day: string; n: number }>; reviews: number; cards: number };
}

export interface ReviewResult {
  /** It had already been recorded; nothing changed this time. */
  duplicate: boolean;
  /** Days until the card comes back; null if it retired. */
  days: number | null;
  retired: boolean;
  /** A Produce card for the word now exists. */
  produceOpened: boolean;
  /** Words whose cards lapsed because they were tapped. */
  lapsed: string[];
  /** Retired sentences brought back. */
  revived: number;
  /** The rest is the receipt: the same changes, in enough detail to read back. */
  /** Days the card had been set to wait before this answer; null for a new card. */
  was: number | null;
  /** The odds it would be remembered, 0 to 1, at the moment it was answered; null for a new card. */
  odds: number | null;
  /** FSRS difficulty, 1 easy to 10 hard, before (null for a new card) and after. */
  difficulty: { before: number | null; after: number };
  /** A sentence card's clean reads before and after, and how many retire it. */
  cleanReads: { before: number; now: number; need: number } | null;
  /** Deck words counted as read in a sentence once more, and those for which it was the first time. */
  exposed: string[];
  firstSeen: string[];
  /** Each lapsed word's card: what it had been set to, and when it is back. */
  lapses: Array<{ word: string; was: number | null; days: number }>;
  /**
   * Dictionary words tapped that aren't in the deck and had been read from
   * their characters (支出 from 支 + 出): now to be learnt whole, with how
   * many sentences they lock. Their characters don't lapse.
   */
  whole: Array<{ word: string; sentences: number }>;
  /**
   * A sentence the answer locked (a word in it now to be learnt whole): the
   * words keeping it locked. Its card sleeps until they are in the deck, so
   * `days` is when it would be due, not when it comes back. Empty otherwise.
   */
  lockedBy: string[];
  /**
   * A sentence read cleanly: its words not in the deck that are words of
   * their own, read from their characters (收银员): offered to add, as a tap
   * on Forgot would have locked them. At most `ADDABLE_MAX` (3).
   */
  addable?: Array<{ word: string; pinyin: string | null; gloss: string | null }>;
  /** The sentences brought back, as written. */
  revivedSentences: string[];
  /** If a Recall card opened: days until it is due, 0 for at once. */
  recallIn: number | null;
}

export interface SentenceRow {
  id: number;
  zh: string;
  en: string | null;
  blockers: string[];
  sources: string[];
  /** Split by dictionary because the deck's pinyin didn't fit. */
  dictionarySplit: boolean;
  /** Where its card stands, if it has one. */
  card: "new" | "reading" | "retired" | null;
}

/** One sentence in full, for its page on Cards › Sentences. */
export interface SentenceDetail {
  /** Its words, with each one's reading and meaning for a tap. */
  sentence: SentenceInfo;
  /** The words still keeping it locked; none when it is readable. */
  blockers: string[];
  dictionarySplit: boolean;
  /** For each of its words, in order: how it stands, and whether it is a deck word (with a sheet of its own). */
  words: Array<{ standing: WordStanding; inDeck: boolean }>;
  /** Its sentence card, once it has one. */
  card: { state: "new" | "reading" | "retired"; history: CardHistory; /** Put out of review by the owner. */ suspended: boolean } | null;
}

/** How much of one level of a word list is in the deck. */
export interface LevelCoverage {
  /** The list as Pleco files it: "HSK 3.0/Level 2". */
  list: string;
  /** "Level 2". */
  name: string;
  total: number;
  inDeck: number;
  /**
   * The words in the deck, by where their Read card stands. Waiting: not yet
   * answered here, so still on Pleco's word. Then, once answered here, by how
   * long the card would be remembered: young under three weeks, mature under
   * six months, strong beyond.
   */
  waiting: number;
  young: number;
  mature: number;
  strong: number;
}

export interface Coverage {
  /** One group per HSK scheme, its levels in order. */
  groups: Array<{ label: string; note: string; levels: LevelCoverage[] }>;
  /** Words in the deck, and how many of them are on none of these lists. */
  deck: number;
  unlisted: number;
}

/** A Pleco word list, or a category above lists ("HSK标准教程/HSK标准教程5"): its words counted once each. */
export interface ListNode {
  /** The path, "/" between category names. */
  list: string;
  total: number;
  inDeck: number;
  /** Its words a session would deal today (one card a word). */
  due: number;
  /** Its new words waiting for Learn. */
  toLearn: number;
  /** A list another app keeps: "龙库" is the chengyu 龙库 plays, linked both ways. */
  linked?: "longku";
  /** A list made from the owner's own content ("Spotify" and its songs), or written by the owner's agent ("Muse"), not a study list. */
  source?: "spotify" | "muse";
  /** A song's: what Spotify calls it, who sings it, and its link (none for songs Pleco brought). */
  song?: { title: string; artist: string | null; url: string | null };
}

/**
 * Where a lookup was asked from, when it was a card (查 on a review card or a
 * new word's Learn card): kept beside the question, so what the owner had to
 * look up while studying a word can be read back later, by a model judging
 * how well the word is known among others.
 */
export interface LookupFrom {
  card: number;
  word: string | null;
  kind: "read" | "produce" | "sentence";
  via: "review" | "learn";
  /** The sentence on the card. */
  sentence: number | null;
  /** The review session, or Learn's step. */
  session: string | null;
  step: string | null;
}

/** A word on a list, in the deck or not. */
export interface ListWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  inDeck: boolean;
}

/** A source of sentences (a deck, a book's lessons) and where its sentences stand. */
export interface SourceCounts {
  source: string;
  readable: number;
  oneAway: number;
  locked: number;
  /** Of its sentences, how many are suspended. */
  suspended: number;
}

/** A suspend-all, kept to undo: the sources it named and how many sentences it newly suspended. */
export interface SourceAction {
  id: number;
  at: number;
  sources: string[];
  sentences: number;
}

/** A word on a list that isn't in the deck yet. */
export interface MissingWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
}

export interface Blocker {
  word: string;
  /** Sentences this word alone is blocking. */
  unlocks: number;
  /** In one of the Pleco word lists: something to learn rather than a name. */
  listed: boolean;
  pinyin: string | null;
  gloss: string | null;
}

/** What the app knew when a bug was filed. */
export interface BugContext {
  url: string;
  /** The tab, and whether a review had the screen. */
  screen: string;
  viewport: { width: number; height: number; dpr: number };
  userAgent: string;
  theme: "light" | "dark";
  /** The deployed commit, where Vercel says. */
  build: string | null;
  /** What the screens on show reported about themselves: the card in a session, say. */
  state: Record<string, unknown>;
  /** The last few errors the page saw, newest last. */
  errors: Array<{ at: number; message: string }>;
  /** Answers waiting in the outbox. */
  pending: number;
}

export type BugStatus = "open" | "fixed" | "wontfix";

/** A bug the owner filed from the app. */
export interface BugReport {
  id: number;
  at: number;
  text: string;
  context: BugContext;
  hasImage: boolean;
  status: BugStatus;
  /** What was done about it. */
  note: string | null;
  closedAt: number | null;
}

/** The kinds of question Look up answers (chongfuxi/CLAUDE.md, Look up). */
export type LookupKind = "pairing" | "meaning" | "synonyms" | "tone" | "pattern" | "expression" | "reading" | "breakdown";

/** What an option is judged on. */
export type LookupPoint = "meaning" | "pairing" | "grammar" | "register" | "tone" | "frequency";

/** Where a judgment came from. "model" is the model's own knowledge, shown as such. */
export type LookupSource = "corpus" | "dictionary" | "deck" | "model";

/** One of the owner's sentences, as evidence. */
export interface LookupSentence {
  id: number;
  zh: string;
  en: string | null;
  readable: boolean;
  /**
   * On a sense's example: the longer word the sense's word is only part of
   * here (县 in 县城), so it isn't a sentence of the word as its card counts
   * them. Null when it stands as a word of its own.
   */
  within?: string | null;
}

/** One judgment on a word, and where it came from; checked against the evidence. */
export interface LookupJudgment {
  point: LookupPoint;
  says: string;
  source: LookupSource;
  count: number | null;
  checked: boolean;
}

/**
 * A piece of an answer. The model composes each answer from these (lookup.ts,
 * ANSWER_SCHEMA); the app draws them, and the check has been over each.
 */
export type LookupBlock =
  /** The phrase with ___ for the asked part, and every candidate for it: those that fit with a tag, near misses with why not. */
  | { type: "gap"; frame: string; options: Array<{ zh: string; label: string; fits: boolean; why: string }> }
  /** Numbered words that fit: when each is the one, why, the evidence, the owner's sentences. */
  | {
      type: "sense";
      items: Array<{ zh: string; label: string; why: string; count: number | null; points: LookupJudgment[]; examples: LookupSentence[] }>;
    }
  /** Two or three words side by side on the same rows. A cell may be marked yes or no. */
  | { type: "contrast"; words: string[]; rows: Array<{ aspect: string; cells: Array<{ text: string; mark: "yes" | "no" | "none" }> }> }
  /** Words placed along one line between two ends (good ↔ bad), 0 at the left, 1 at the right. */
  | { type: "scale"; left: string; middle: string; right: string; points: Array<{ zh: string; gloss: string; at: number }> }
  /** A template with {A}-style slots, what each slot takes, and fillings with the slot words marked. */
  | {
      type: "pattern";
      template: string;
      slots: Array<{ name: string; note: string }>;
      fillings: Array<{ zh: string; en: string | null; marks: string[]; mine: boolean }>;
    }
  /** The rule behind the answer: a head word and what it combines with, from the owner's sentences where counted. */
  | { type: "family"; head: string; rule: string; members: Array<{ zh: string; count: number | null }> }
  /** The likely mistake beside the fix. */
  | {
      type: "wrong-right";
      wrong: string;
      right: string;
      why: string;
      /**
       * The owner's sentences that say the "wrong" part after all (`key`, the
       * part that differs and a character either side), when any do: then the
       * model's warning is in doubt and the block shows them, not a strike.
       */
      used?: { key: string; count: number; examples: LookupSentence[] };
    }
  /** One sentence: the owner's (by id, as stored), or labelled as written by the model. */
  | { type: "example"; zh: string; en: string | null; mine: boolean; readable: boolean }
  | {
      /**
       * A word taken apart: each character with its reading in this word
       * (from ours, never the model), what it means here, and words of the
       * owner's deck that share it (filled in when shown); then the
       * characters' literal sense put together.
       */
      type: "parts";
      word: string;
      chars: Array<{ zh: string; pinyin: string | null; gloss: string; also: string[] }>;
      literal: string;
    }
  | {
      /**
       * The one thing worth knowing that the other blocks don't show, of any
       * kind: a structure in the question (是…的 around 围绕X转), a cultural
       * point, why something sounds formal. `label` names the kind ("Grammar
       * in your question"); `title` the Chinese it is about, or ""; `shape`,
       * for a structure, the question's words with its inside in braces
       * ("是{围绕X转}的"), or "". The model's own, at most one.
       */
      type: "note";
      label: string;
      title: string;
      shape: string;
      text: string;
    };

/** What the app knows about a word shown in an answer: our reading and meaning, and where it stands in the deck. */
export interface LookupWord {
  /** From our readings code, never the model. */
  pinyin: string | null;
  gloss: string | null;
  inDictionary: boolean;
  /** For a phrase that isn't a headword (得了心脏病): the headwords it splits into, each in the words map too. */
  parts?: string[];
  /** Looked up each time the answer is shown, not kept with it. */
  deck?: LookupDeck;
}

/** One answer to "what do I say here", after the check: blocks, each fact in them traced to the evidence. */
export interface LookupAnswer {
  query: string;
  /** The model that answered, and when. */
  model: string;
  at: number;
  /** How the query was read: its parts, which of them is the question, and what kind of question it is. */
  reading: { parts: Array<{ text: string; asked: boolean }>; kind: LookupKind; note: string };
  /** In the order drawn: the headline block first, examples last (`orderBlocks`). */
  blocks: LookupBlock[];
  /** Every word a block names as a candidate, an entry or a point on a scale. */
  words: Record<string, LookupWord>;
  /** A sentence or two the blocks don't show; folded away under the answer. */
  summary: string;
  /** What the check took out or marked, and why. */
  checks: string[];
  usage: { input: number; output: number; calls: number };
}

/** The first shape of an answer (options rather than blocks), as kept before October 2026's blocks. Converted on read. */
export interface LookupAnswerV1 {
  query: string;
  model: string;
  at: number;
  reading: LookupAnswer["reading"];
  frame: string;
  senses: Array<{ label: string; words: string[] }>;
  gist?: string;
  options: Array<{
    zh: string;
    label?: string;
    pinyin: string | null;
    gloss: string | null;
    inDictionary: boolean;
    fits: boolean;
    verdict: string;
    points: LookupJudgment[];
    examples: LookupSentence[];
    wrong: string;
    right: string;
  }>;
  written: Array<{ zh: string; en: string }>;
  summary: string;
  checks: string[];
  usage: { input: number; output: number; calls: number };
}

/** Where a word in an answer stands in the deck: in it (and how strong its Read card is), on a Pleco list, a name, or not at all. */
export interface LookupDeck {
  status: "deck" | "listed" | "name" | null;
  /** For a deck word: not yet answered here, under three weeks strong, under six months, or beyond. */
  stage: "new" | "young" | "mature" | "strong" | null;
}

/** A word of the corpus offered as Look up's question is typed (no model): it opens the word's page. */
export interface WordSuggestion {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  /** In the deck, or only on a list. */
  inDeck: boolean;
  /** What it matched: its characters, its pinyin, or its English. */
  by: "chinese" | "pinyin" | "english";
}

/** One of the owner's sentences whose translation has a situation's words, the Chinese words for them marked. */
export interface SentenceSuggestion {
  id: number;
  zh: string;
  en: string;
  readable: boolean;
  /** Corpus words in it whose senses match what was typed. */
  marked: string[];
}

/** A lookup in the history, with the owner's verdict on it. */
export interface LookupListed {
  query: string;
  at: number;
  kind: LookupKind | null;
  verdict: "right" | "wrong" | null;
  note: string | null;
  /** The words of the corpus it was about: asked from their cards, or named in it. */
  words: string[];
}

/** A word opened from Look up (a suggestion, a chip), its latest opening: in the history beside the questions. */
export interface LookupViewed {
  word: string;
  at: number;
  pinyin: string | null;
  gloss: string | null;
  inDeck: boolean;
}

/** A group of words sharing an English key (synonyms.ts): a row of Cards › Synonyms. */
export interface SynonymGroupRow {
  key: string;
  /** Other keys sharing exactly these words ("detect" beside "become aware"). */
  also: string[];
  /** The owner's words, then, for a group found in the dictionary by a search, some of the dictionary's (`dictionary`). */
  words: Array<{ word: string; inDeck: boolean; dictionary?: boolean }>;
  /** Found in the dictionary by a search, not one of the owner's groups. */
  fromDictionary?: boolean;
  /** Forgots on its words lately, and sentences forgotten with two of them tapped: how much it trips you. */
  trouble: number;
  confused: number;
}

/** One word of a group, side by side with the others. */
export interface SynonymWord {
  word: string;
  pinyin: string | null;
  /** "deck", "listed", or "dictionary" (not a word of the owner's). */
  status: "deck" | "listed" | "dictionary";
  /** Its senses, and which of them gives the shared key. */
  senses: string[];
  shared: string;
  hsk: { old: string | null; v3: string | null } | null;
  /** Each character with a short meaning, for what it brings to the word. */
  chars: Array<{ ch: string; gloss: string | null }>;
  /** The words most often right before and after it in the owner's sentences. */
  before: Array<{ word: string; n: number }>;
  after: Array<{ word: string; n: number }>;
  /** One of the owner's readable sentences with it. */
  example: { id: number; zh: string; en: string | null } | null;
  /** The owner's record: Read strength (days), Forgots in all, sentences it is in. */
  record: { strength: number | null; forgot: number; sentences: number } | null;
}

/** A group's page: its words side by side, the pairs that get confused, and the AI's comparison if made. */
export interface SynonymGroup {
  key: string;
  words: SynonymWord[];
  /** Pairs of its words tapped together in forgotten sentences. */
  confused: Array<{ a: string; b: string; n: number }>;
  compare: SynonymCompare | null;
}

/** The model's comparison of a group's words (synonyms.ts, compareGroup). */
export interface SynonymCompare {
  at: number;
  model: string;
  /** The words it compared; stale once the group's words differ. */
  words: string[];
  stale: boolean;
  summary: string;
  /** Rows of a table: a dimension (register, object, …) and what each word does on it. */
  dimensions: Array<{ name: string; values: Record<string, string> }>;
  /** Each word: its core in a phrase, when to use it, and an example. */
  each: Array<{ zh: string; core: string; useWhen: string; example: { zh: string; en: string } }>;
  /** Mistakes to avoid between them. */
  pitfalls: string[];
  /** Which one fits: the owner's sentences blanked, the group's words as options. */
  quiz: Array<{ prompt: string; choices: string[]; answer: string; explain: string; sentence: { id: number; en: string | null } | null }>;
}

/**
 * A card in Muse's review (app/api/chongfuxi/drill.ts): any of a few shapes,
 * whichever the agent judges most useful for the problem it aims at. Each
 * says what it aims at (`why`), the words it is about (`focus`) and, after
 * the answer, what to take from it (`explain`).
 */
export type DrillCard = { focus: string[]; why: string; explain: string } & (
  | { type: "flip"; front: string; back: string; hint: string }
  | { type: "cloze"; zh: string; answer: string; en: string; options: string[] }
  | { type: "choice"; prompt: string; options: string[]; answer: number }
  | { type: "order"; pieces: string[]; en: string }
  | { type: "produce"; en: string; answer: string; accept: string[]; hint: string }
  | { type: "listen"; zh: string; en: string }
);

export interface DrillResult {
  grade: "got" | "missed";
  /** What was typed, for a produce card. */
  given: string | null;
  at: number;
}

/** A day's review, written by Muse. */
export interface Drill {
  day: string;
  at: number;
  model: string;
  title: string;
  /** A line from Muse on what it aimed at today. */
  note: string;
  cards: DrillCard[];
  /** By card index: the latest result. */
  results: Record<number, DrillResult>;
  today: boolean;
}

/** A retelling of a reading, graded by the app's model. */
export interface Retell {
  /** Which question (index), what was said or typed. */
  q: number;
  answer: string;
  grade: "correct" | "almost" | "wrong";
  /** How a native speaker would say it, keeping their meaning. */
  fixed: string;
  /** What was wrong and why, or what was good. */
  why: string;
  /** Whether it answers the question, as the text has it. */
  understood: boolean;
  at: number;
}

/** A native piece Muse found for the owner to read (app/api/chongfuxi/reading.ts). */
export interface Reading {
  id: number;
  day: string;
  url: string;
  kind: "web" | "youtube";
  title: string | null;
  /** Why Muse picked it. */
  why: string;
  /** Questions to retell it by, in Chinese with their English. */
  questions: Array<{ zh: string; en: string }>;
  /** When it was found: share of its words known, its length, its new words. */
  knownPct: number;
  chars: number;
  newWords: string[];
  /** Words tapped while reading it. */
  tapped: string[];
  model: string;
  openedAt: number | null;
  doneAt: number | null;
  retells: Retell[];
}

/** A sentence with one word, then the same with the other: the pair a note's answer shows. */
export interface NotePair {
  mine: { zh: string; en: string };
  theirs: { zh: string; en: string };
}

/** Muse's answer to a note written after a Forgot (app/api/chongfuxi/notes.ts). Every answer is kept. */
export interface NoteAnswer {
  id: number;
  at: number;
  model: string;
  /** The word it was mixed up with, when there was one. */
  partner: string | null;
  /** How they differ, or what the note was asking, in a sentence or two. */
  difference: string;
  pair: NotePair | null;
}

/** A note the owner wrote after forgetting a card, with Muse's answers (none until Muse gets to it). */
export interface NoteEntry {
  /** The answer it was written with (chongfuxi_review.id). */
  id: string;
  at: number;
  kind: CardKind;
  /** The card's word; null for a sentence card. */
  word: string | null;
  sentence: { id: number; zh: string; en: string | null } | null;
  /** A sentence card's words marked as the trouble. */
  tapped: string[];
  note: string;
  /** Words the note names (other than the card's own). */
  named: string[];
  answers: NoteAnswer[];
}

/** A word on the mix-up map (mixups.ts). */
export interface MixupNode {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  standing: "deck" | "listed" | "dictionary";
  /** Forgots (and lapses from being tapped) in the last 90 days. */
  misses: number;
  /** Not mixed up with anything: a word sharing an English key with one that was, drawn faint. */
  synonym?: boolean;
}

/** Two words taken for each other, and why we think so. */
export interface MixupEdge {
  a: string;
  b: string;
  /** The English key the two share, on a synonym line (not a mix-up): drawn faint, weight 0. */
  key?: string;
  /** 2 a note, 1 a lookup (MIXUP_WEIGHT). */
  weight: number;
  /** Notes written after a Forgot that join them, newest first, with Muse's difference when answered. */
  notes: Array<{ id: string; at: number; kind: CardKind; word: string | null; note: string; sentence: string | null; difference: string | null }>;
  /** Lookups comparing just the two. */
  lookups: Array<{ query: string; at: number }>;
}

export interface MixupCluster {
  nodes: MixupNode[];
  edges: MixupEdge[];
  weight: number;
  last: number;
}

export interface MixupMap {
  clusters: MixupCluster[];
  /** Pairs in all, and notes read. */
  pairs: number;
  notes: number;
}

/** An answer shown on a word card's back. */
export interface CardNoteAnswer {
  /** The note's card word, and what it was taken for. */
  word: string;
  partner: string | null;
  note: string;
  difference: string;
  pair: NotePair | null;
  at: number;
}

/** A subtitle line of an episode (app/api/chongfuxi/episodes.ts): times in ms, its Chinese (simplified), its English if the file had one. */
export interface EpisodeLine {
  s: number;
  e: number;
  zh: string;
  en: string | null;
}

/** A line a word is said in, in one of the owner's episodes (episodes.ts, `heardIn`): to hear it on the word's card. */
export interface EpisodeHeard {
  id: number;
  show: string;
  episode: string;
  video: string | null;
  offset: number;
  /** The line's index in the episode, the line, and the one before it (for a lead-in). */
  i: number;
  line: EpisodeLine;
  before: EpisodeLine | null;
}

/** A trouble word a paragraph to write in Chinese is built around (paragraph.ts). */
export interface ParagraphTarget {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  /** Why it is trouble, in a few words ("Recall wrong 2 of its last 3", "forgotten 3 times this month"). */
  why: string;
  /** The words of the English paragraph that call for it. */
  en: string;
}

/** A try at a paragraph, graded by the model. */
export interface ParagraphTry {
  at: number;
  answer: string;
  grade: "correct" | "almost" | "wrong";
  /** Their Chinese with as little changed as makes it right and natural. */
  fixed: string;
  /** One or two sentences on how it went. */
  why: string;
  /** Each mistake: what they wrote, what to write, why. */
  points: Array<{ wrong: string; right: string; why: string }>;
  /** Each trouble word: used as it should be, something else said in its place, or left out. */
  targets: Array<{ word: string; used: "yes" | "other" | "no"; said: string }>;
}

/** An English paragraph to write in Chinese, built around the owner's trouble words. */
export interface Paragraph {
  id: number;
  at: number;
  title: string;
  en: string;
  /** One way to say it, shown once tried. */
  zh: string;
  targets: ParagraphTarget[];
  /** Newest first. */
  tries: ParagraphTry[];
  /** Muse wrote it (agent/paragraph), or the app's model on the spot. */
  by: "muse" | "app";
  /** Muse's: the English and its ideal Chinese a sentence at a time, with why it is said so. */
  sentences: Array<{ en: string; zh: string; note?: string }> | null;
  /** Muse's line on what it is aimed at. */
  note: string | null;
}

export interface ParagraphList {
  /** Newest first, up to PARAGRAPHS_SHOWN. */
  paragraphs: Paragraph[];
}

/**
 * Something new words unlocked (milestones.ts): a list all in the deck, an
 * episode ready to watch, or the level's (level.ts): a tier reached, a count
 * of words, HSK 3.0's core up to a level.
 */
export interface Milestone {
  id: number;
  kind: "list" | "episode" | "tier" | "count" | "core";
  /** The list's path, the episode's id, the tier's index, the count, the core's HSK level. */
  key: string;
  at: number;
  title: string;
  detail: {
    /** The words of the addition that reached it. */
    words?: string[];
    list?: string;
    total?: number;
    episode?: number;
    show?: string;
    name?: string;
    before?: number | null;
    after?: number;
    /** The level's: its Chinese name, reading, English name and line. */
    zh?: string;
    pinyin?: string;
    en?: string;
    line?: string;
    cefr?: string;
    band?: string;
    tier?: number;
    count?: number;
    core?: string;
    /** Words known when it was reached. */
    known?: number;
    /** Reached before the level was measured: kept already seen. */
    earlier?: boolean;
  };
  seen: boolean;
}

/** The owner's Mandarin level (level.ts; the tiers in lib/level.ts). */
export interface LevelReport {
  /** Deck words, not suspended. */
  known: number;
  /** Of them, with a Read card 21 days stable or more. */
  solid: number;
  /** HSK 3.0's words at each level (each word at its lowest), and how many known; empty with no lists. */
  hsk: Array<{ level: "1" | "2" | "3" | "4" | "5" | "6" | "7-9"; total: number; known: number }>;
  /** The tier held, and the one the count of words alone would give. */
  tier: number;
  bySize: number;
  /** When HSK 3.0's core holds the tier back. */
  held: {
    /** HSK 3.0 levels 1 to this (1–7). */
    core: number;
    label: string;
    /** Its share known now. */
    share: number;
    /** Words more to know to reach the bar. */
    need: number;
    /** Some of those missing, the commonest first. */
    words: Array<{ word: string; pinyin: string | null; gloss: string | null }>;
  } | null;
  /** When each milestone was reached, by "tier:9", "count:1000", "core:3". */
  reached: Record<string, { at: number; earlier: boolean }>;
}

/** A topic's (or node's) fluency: understand and say, 0–1, weighted by how common each word is; how many words; understand per tier (Core … Specialist). */
export interface TopicFigures {
  understand: number;
  say: number;
  words: number;
  /** Understand per tier, null for a tier with no words. */
  tiers: Array<number | null>;
}

/** A topic on the Topics home (topics.ts). */
export interface TopicListed {
  id: number;
  zh: string;
  en: string;
  at: number;
  /** Subtopics under it, all levels. */
  nodes: number;
  figures: TopicFigures;
}

/** A word in a topic: its tier there (0 core … 3 specialist), how well the owner knows it, how common it is. */
export interface TopicWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  tier: 0 | 1 | 2 | 3;
  standing: "missing" | "learning" | "understand" | "say";
  perBillion: number | null;
}

/** A node of a topic's tree: its fluency is its whole subtree's; `words` are its own, by tier; `costly` the subtree's missing words, commonest first. */
export interface TopicNode {
  id: number;
  parent: number | null;
  zh: string;
  en: string;
  depth: number;
  figures: TopicFigures;
  words: TopicWord[];
  costly: TopicWord[];
}

export interface TopicTree {
  id: number;
  zh: string;
  en: string;
  at: number;
  nodes: TopicNode[];
}

/** What a clip feed is made of (clipfeed.ts): words due, answered lately, forgotten lately, just learnt, or a whole episode in order. */
export type ClipMode = "due" | "recent" | "trouble" | "learnt" | "episode";

/** A clip to hear: a run of lines of one episode, and the feed's words said in it. */
export interface FeedClip {
  key: string;
  id: number;
  show: string;
  episode: string;
  video: string | null;
  offset: number;
  /** The first line's index in the episode. */
  from: number;
  lines: EpisodeLine[];
  words: string[];
}

export interface ClipFeed {
  mode: ClipMode;
  clips: FeedClip[];
  /** Each word marked: its reading and meaning. */
  looks: Record<string, { pinyin: string | null; gloss: string | null }>;
  /** How many of the mode's words are said somewhere. */
  words: number;
}

/** A scene, as a chapter to scrub to: from line `start` to the next scene's. */
export interface EpisodeScene {
  start: number;
  /** A short title in Chinese (episodes prepped before then have English here); its English. */
  title: string;
  titleEn?: string;
  /** What happens, in simple Chinese and in English (spoilers are fine: the owner's choice). */
  summary: string;
  summaryEn: string;
  /** Slang, dialect, culture: what the lines take for granted. */
  notes: string[];
  /** Muse's question to retell the chapter by, after watching it. */
  question?: { zh: string; en: string } | null;
}

/** A word of the episode not known yet, as Muse ranked it: must know, nice to know, or skip. */
export interface EpisodeWord {
  word: string;
  tier: "must" | "nice" | "skip";
  /** Muse's call on whether it is worth keeping in the deck after the show; null leaves it to the app. */
  keep?: boolean | null;
  note: string | null;
  /** How often it is said in the episode. */
  count: number;
  pinyin: string | null;
  gloss: string | null;
  inDeck: boolean;
}

/** An episode in the list (links and figures only: readable by anyone). */
export interface EpisodeListed {
  id: number;
  show: string;
  episode: string;
  title: string | null;
  at: number;
  lineCount: number;
  /** Length, ms. */
  duration: number;
  prepped: boolean;
  /** Share of its words known when last opened (0–1). */
  known: number | null;
  /** When Muse last changed it (subtitles, prep or line notes), for the New badge. */
  updatedAt: number;
}

/** What a Muse note on a line is about, like a Genius annotation's kind. */
export type LineNoteKind = "trouble" | "slang" | "grammar" | "culture" | "meaning" | "listening";

/** Muse's note on a subtitle line: the part it is about (a run of the line, or the whole line), what kind, and what to know. */
export interface EpisodeLineNote {
  i: number;
  /** The run of the line it is about, exactly as written; null for the whole line. */
  quote: string | null;
  kind: LineNoteKind;
  text: string;
  /** Corpus words it is about. */
  words: string[];
}

/** Someone in an episode: their name as written, its reading, and who they are (Muse's cast). */
export interface EpisodeCastMember {
  name: string;
  pinyin: string | null;
  /** Who they are, in English, a few words ("the hotel's front desk manager; Xu Hongdou's boss"). */
  who: string;
}

/**
 * Muse's study note on a hard line (POST agent/episodes/blurbs): everything to
 * learn the sentence in one place, shown at the top of the line's panel.
 */
export interface EpisodeLineBlurb {
  i: number;
  /** What it means, said naturally (not the subtitle's English). */
  meaning: string;
  /** How it is built: literally, piece by piece; "" when nothing to add. */
  literal: string;
  /** The parts worth knowing: a word, a pattern or a sound, each with what it does here. */
  parts: Array<{ zh: string; text: string }>;
  /** One thing to take away, or how to say something like it; "" when none. */
  tip: string;
}

/** A word in an episode the owner has had trouble with: a stuck word's category, a recent Forgot, or a note written about it. */
export interface EpisodeTrouble {
  word: string;
  kind: ReviveCategory | "forgot" | "note";
  why: string;
  partner: string | null;
}

/** A word of a subtitle line, as it lives in the owner's corpus. */
export interface LineWordInfo {
  word: string;
  standing: WordStanding;
  pinyin: string | null;
  gloss: string | null;
  status: "deck" | "listed" | "name" | null;
  cards: Array<{ kind: "read" | "produce"; stability: number; due: number; answered: number; lapses: number; suspended: boolean }>;
  hook: string | null;
  notes: NoteEntry[];
  lookups: Array<{ query: string; verdict: string | null }>;
  sentences: { readable: number; all: number; example: { zh: string; en: string | null } | null };
  /** Times it is said in this episode. */
  inEpisode: number;
  /** Not a deck word but read through these deck words (福利 + 院); null otherwise. */
  parts: string[] | null;
}

/**
 * A line picked to practise before watching: heard, then read. The lines
 * are the easiest one or two for each must-know and trouble word, and every
 * line Muse annotated.
 */
export interface EpisodeCard {
  /** The line. */
  i: number;
  /** The words it was picked for. */
  words: string[];
  why: Array<"must" | "trouble" | "note">;
  /** The latest answer, and how many times it was answered. */
  result: "got" | "again" | null;
  tries: number;
}

/** How ready the owner was for an episode on a study day. */
export interface EpisodeProgress {
  day: string;
  known: number;
  ready: number;
  lines: number;
  /** Must-know words not learnt yet. */
  mustLeft: number;
  /** Share of word occurrences known only as prepped for the show. */
  prepped?: number;
}

/** An episode opened for study. Owner only: the subtitles aren't ours to serve. */
export interface EpisodeView extends EpisodeListed {
  model: string | null;
  /** Each line with its words marked as the text analyser marks them (names as known). */
  lines: Array<EpisodeLine & { tokens: TextToken[] }>;
  /** Muse's scenes, or, until it has prepped the episode, scenes cut at the pauses. */
  scenes: Array<EpisodeScene & { end: number; known: number }>;
  autoScenes: boolean;
  /** Words not known, Muse's must-knows first, then by how often they are said. */
  words: EpisodeWord[];
  names: string[];
  /** The HSK levels (old and 3.0) of the script's words that have one, from the lists they are on. */
  hsk: Record<string, WordInfo["hsk"]>;
  /** Who's who, Muse's cast; or the names alone, with no who, until it writes one. */
  cast: EpisodeCastMember[];
  questions: Array<{ zh: string; en: string }>;
  retells: Retell[];
  /** Shares (0–1): words known now; known once the must-knows are learnt; lines readable now. */
  /** Shares known (counting words prepped for the show), known with the must-knows, lines readable, and prepped for the show alone. */
  coverage: { known: number; ready: number; lines: number; prepped: number };
  /** What to learn next to be ready, at most PREP_MAX words: those worth keeping go to the deck, the rest are learnt for the show only. */
  plan: EpisodePlan;
  /** The same, a point per study day it was measured (opened, or the list read), oldest first. */
  progress: EpisodeProgress[];
  looks: Record<string, { p: string; gloss: string | null } | null>;
  /** Its words of two or more characters that aren't deck words, though they may read as known (摇号 through 摇 + 号). */
  outside?: string[];
  /** Hard lines looked over in the quick pass before watching (Preview), by index. */
  previewed?: number[];
  /** Lines already among the owner's sentences, by index. */
  saved?: number[];
  /** The Muse list its must-know words are filed under, for Learn and Review. */
  /** Its YouTube video id, to play it with the script following; and video time minus subtitle time (ms). */
  video: string | null;
  offset: number;
  list: string | null;
  /** Muse's notes on lines, by line. */
  notes: EpisodeLineNote[];
  /** Muse's study notes on hard lines, by line. */
  blurbs: EpisodeLineBlurb[];
  /** Words in the episode the owner has had trouble with, by word. */
  trouble: Record<string, EpisodeTrouble>;
  /** The lines to practise, in story order. */
  deck: EpisodeCard[];
}

/** A week of study in figures, counted by the app (week.ts): the facts a debrief rests on. */
export interface WeekFigures {
  /** The seven study days, oldest to newest (YYYY-MM-DD). */
  from: string;
  to: string;
  days: number;
  minutes: number;
  answers: { read: number; recall: number; sentence: number; total: number; got: number };
  /** The seven days before, for comparison. */
  before: { days: number; minutes: number; total: number; got: number };
  /** Words through Learn this week. */
  learnt: string[];
  /** Word cards that passed three weeks' strength this week. */
  matured: Array<{ word: string; kind: "read" | "produce" }>;
  /** Words forgotten most this week, at least twice. */
  forgotten: Array<{ word: string; times: number }>;
  /** Words to revive now, by category. */
  stuck: Array<{ word: string; category: string; why: string }>;
  lookups: Array<{ query: string; verdict: string | null }>;
  notes: number;
  /** Muse's reviews this week: cards answered, got. */
  drills: { answered: number; got: number };
  /** Each episode's words known at the start and end of the week. */
  episodes: Array<{ id: number; show: string; episode: string; from: number | null; to: number | null }>;
}

/** A part of Muse's weekly debrief. */
export interface WeekSection {
  kind: "better" | "stuck" | "looked" | "focus" | "note";
  title: string;
  text: string;
  /** Words it is about, each opening its page. */
  words: string[];
}

/** Muse's weekly debrief, with the figures it was written from. */
export interface WeekReport {
  to: string;
  at: number;
  model: string;
  title: string;
  sections: WeekSection[];
  /** The words Muse will aim at next week. */
  focus: string[];
  figures: WeekFigures;
}

/**
 * A block on Muse's daily page (musepage.ts): Muse lays the page out from
 * these, in any order and mix. `id` names it for what the owner does on it.
 */
export type MuseBlock = { id: string } & (
  | { type: "heading"; text: string }
  | { type: "text"; text: string; words: string[] }
  | { type: "callout"; label: string; text: string; tone: "info" | "good" | "warn"; words: string[] }
  | { type: "passage"; title: string; zh: string; en: string; source: { url: string; name: string } | null; words: string[] }
  | { type: "cards"; title: string; cards: DrillCard[] }
  | { type: "ask"; zh: string; en: string; about: string | null; check: "now" | "muse"; hint: string }
  | { type: "words"; title: string; words: Array<{ word: string; note: string }> }
  | { type: "figures"; items: Array<{ label: string; value: string; note: string }> }
  | { type: "link"; url: string; title: string; note: string }
  | { type: "episode"; episode: number; line: number | null; note: string }
  | { type: "fold"; title: string; blocks: MuseBlock[] }
);

/** Something the owner did on a block, kept for Muse to read. */
export interface MuseEvent {
  block: string;
  at: number;
  kind: "open" | "card" | "answer" | "tap" | "done";
  data: Record<string, unknown>;
}

/** What a block needs from the server to be drawn: a passage marked, words with where they stand, an episode's name. */
export type MuseFilled =
  | { kind: "passage"; text: TextAnalysis }
  | { kind: "words"; words: Array<{ word: string; pinyin: string | null; gloss: string | null; standing: "deck" | "learning" | "listed" | "new" }> }
  | { kind: "episode"; show: string; episode: string; known: number | null };

/** Muse's page for a day. */
export interface MusePage {
  day: string;
  at: number;
  model: string;
  title: string;
  /** A line from Muse over the page. */
  note: string;
  /** "scroll": one page; "steps": a step per heading, one at a time. */
  style: "scroll" | "steps";
  blocks: MuseBlock[];
  /** By block id, filled in when opened. */
  filled: Record<string, MuseFilled>;
  events: MuseEvent[];
  today: boolean;
}

/** A page in the list of Muse's pages. */
export interface MusePageListed {
  day: string;
  at: number;
  title: string;
  blocks: number;
  /** Blocks the owner did something on. */
  touched: number;
  today: boolean;
}

/** A word to learn for an episode, with what learning it does for the episode. */
export interface EpisodePlanWord {
  word: string;
  pinyin: string | null;
  gloss: string | null;
  note: string | null;
  must: boolean;
  /** How often it is said, and the lines it alone keeps unreadable. */
  count: number;
  unlocks: number;
  /** Why it is worth keeping (an HSK level, how many of the owner's sentences have it, Muse), or null for the show only. */
  keepWhy: string | null;
  /** Lines to learn it from, easiest first. */
  lines: number[];
}

/** The next round of prep for an episode: worth keeping (to the deck), for the show only, and what is left to skip. */
export interface EpisodePlan {
  /** Chapter by chapter, for bite-size prep: each chapter's key words and the lines to check listening on. */
  chapters: EpisodeChapterPlan[];
  keep: EpisodePlanWord[];
  show: EpisodePlanWord[];
  skip: Array<{ word: string; count: number }>;
  /** Words prepped for the show so far. */
  prepped: string[];
  /** Readiness now, and once the plan's words are learnt. */
  now: { known: number; lines: number };
  after: { known: number; lines: number };
}

/** A chapter's round: prep its key words, watch it, check, done. */
export interface EpisodeChapterPlan {
  /** The words that do most for this chapter, at most CHAPTER_WORDS, worth keeping or for the show as in the plan. */
  words: EpisodePlanWord[];
  /** Lines to listen to after watching, in story order. */
  listen: number[];
  done: boolean;
  /** Retellings of the chapter, oldest first. */
  retells: Retell[];
}

// ------------------------------------------------------------- catalogue --

/** What an item in the catalogue is: a drama or series, a YouTube channel or playlist, one video, a novel… */
export type CatalogKind = "show" | "channel" | "video" | "novel" | "book" | "article" | "podcast" | "other";
/** The owner's mark: not looked at yet, process it (Muse brings it into Watch), not for me, in Watch. */
export type CatalogStatus = "new" | "want" | "hidden" | "done";
/** Level by the share of words known: easy 92%+, with prep 85%+, stretch 75%+, hard below. */
export type CatalogBand = "easy" | "prep" | "stretch" | "hard";

/**
 * Something to watch or read. Indexed first (a 晋江 novel from its library
 * page), levelled later by a sample (its first chapter or episode) against
 * the deck; known is null until then.
 */
export interface CatalogItem {
  id: number;
  url: string;
  /** Where to read or watch it (晋江's mobile reader for a novel). */
  read: string;
  source: string;
  kind: CatalogKind;
  title: string;
  titleEn: string | null;
  creator: string | null;
  image: string | null;
  tags: string[];
  /** The one-line pitch (晋江's 一句话简介). */
  pitch: string | null;
  /** 晋江's genre path ("原创-言情-近代现代-爱情"). */
  genre: string | null;
  finished: boolean | null;
  /** Characters in the whole work, when the source says. */
  size: number | null;
  /** Episodes, videos or chapters. */
  units: number | null;
  /** What the sample was: "Episode 1", "第1章". */
  sample: string | null;
  /** Words in the sample. */
  words: number | null;
  /** Share of the sample's words known now (0–1), and when it was levelled; null until levelled. */
  known: number | null;
  firstKnown: number | null;
  band: CatalogBand | null;
  /** Distinct words in the sample not known. */
  newWords: number | null;
  /** Why it couldn't be levelled (locked, chapter 1 behind a sign-in). */
  levelError: string | null;
  status: CatalogStatus;
  addedAt: number;
}

export type CatalogSort = "easy" | "popular" | "new";
export interface CatalogQuery {
  q?: string;
  band?: CatalogBand | "unlevelled";
  source?: string;
  /** "open" (new and want, the default), or one mark. */
  status?: CatalogStatus | "open";
  sort?: CatalogSort;
  offset?: number;
}
export interface CatalogPage {
  items: CatalogItem[];
  offset: number;
  more: boolean;
  /** Items matching the search and marks, by band (before the band filter). */
  counts: Record<CatalogBand | "unlevelled" | "all", number>;
  sources: Array<{ source: string; count: number }>;
  /** The nightly crawl's last run. */
  crawl: { at: number; report: { pages: number; indexed: number; levelled: number; failed: number; relevelled: number; errors: string[] } } | null;
}

/**
 * Exploring 晋江's library as its own 作品库 page filters it (bookbase.php):
 * each facet's values are that page's parameter numbers.
 */
export const JJ_FACETS = {
  xx: { label: "Pairing", values: [["1", "言情", "Romance"], ["2", "纯爱", "BL"], ["3", "百合", "GL"], ["5", "无CP", "No romance"], ["6", "多元", "Mixed"]] },
  sd: { label: "Era", values: [["1", "近代现代", "Modern"], ["2", "古色古香", "Ancient"], ["4", "架空历史", "Alt history"], ["5", "幻想未来", "Future"]] },
  lx: {
    label: "Type",
    values: [
      ["1", "爱情", "Love"], ["16", "剧情", "Drama"], ["10", "悬疑", "Mystery"], ["9", "惊悚", "Thriller"], ["3", "奇幻", "Fantasy"],
      ["4", "仙侠", "Xianxia"], ["2", "武侠", "Wuxia"], ["7", "科幻", "Sci-fi"], ["5", "游戏", "Games"], ["6", "传奇", "Legend"],
      ["17", "轻小说", "Light novel"], ["8", "童话", "Fairy tale"],
    ],
  },
  isfinish: { label: "Status", values: [["2", "完结", "Finished"], ["1", "连载", "Ongoing"]] },
} as const satisfies Record<string, { label: string; values: ReadonlyArray<readonly [string, string, string]> }>;
export type JjFacet = keyof typeof JJ_FACETS;
/** Its orders. */
export const JJ_SORTS = [
  ["2", "积分", "Top score"], ["4", "收藏数", "Most saved"], ["10", "完结高分", "Best finished"], ["3", "最新发表", "Newest"], ["1", "最近更新", "Just updated"], ["9", "随机", "Random"],
] as const;
/** Tags to explore by: its keyword search matches tags (美食 finds food novels). */
export const JJ_TAGS = [
  "甜文", "轻松", "日常", "爽文", "校园", "都市", "美食", "娱乐圈", "穿越时空", "重生", "系统", "破案", "悬疑推理", "种田文", "年代文",
  "仙侠修真", "星际", "末世", "无限流", "青梅竹马", "群像", "成长", "治愈", "职场", "宫廷侯爵", "现代架空", "沙雕", "救赎", "基建", "直播",
] as const;
export interface ExploreQuery {
  xx?: string;
  sd?: string;
  lx?: string;
  isfinish?: string;
  /** One word, matched against title, author, characters, pitch and tags. */
  keywords?: string;
  sort?: string;
  page?: number;
}
export interface ExplorePage {
  /** In 晋江's order, each now in the index (levelled when it is, else as it is scrolled to). */
  items: CatalogItem[];
  page: number;
  /** Pages there are (100 novels a page), when 晋江 says. */
  pages: number | null;
  /** Another page after this one. */
  more: boolean;
  /** Novels on the page marked Not for me, left out. */
  hidden: number;
}

export interface CatalogDetail extends CatalogItem {
  summary: string | null;
  names: string[];
  /** The sample's words not known, most said first. */
  newList: Array<{ word: string; count: number; pinyin: string | null; gloss: string | null }>;
}

/** What an annotation in a book is about. "new" is the app's own, on a word not known that nobody has annotated. */
export type BookNoteKind = "trouble" | "slang" | "grammar" | "culture" | "meaning" | "chengyu" | "plot" | "dialect" | "new";

/** What the owner did with a word met in a book: into the deck, for this book only, or known already (in every book). */
export type BookWordAction = "deck" | "bookOnly" | "known";

/** A highlight in a chapter and its card. */
export interface BookMark {
  tier: MarkTier;
  kind: BookNoteKind;
  /** The word its buttons act on; null for a note on a phrase that isn't one. */
  word: string | null;
  /** As it stands in the original. */
  quote: string;
  pinyin: string | null;
  /** What it means here. */
  gloss: string | null;
  /** Why or how it is used here, or what to tell it apart from. */
  note: string | null;
  /** Useful beyond this book. */
  keep: boolean;
  /** A dictionary or corpus word, so it can go in the deck. */
  addable: boolean;
  inDeck: boolean;
  action: BookWordAction | null;
  /** Why it is a trouble word, when it is one. */
  trouble: string | null;
  /** Written by the agent, or made by the app from the dictionary. */
  by: "agent" | "app";
}

export interface BookLevelState {
  /** Every chunk has a text at this level. */
  has: boolean;
  /** Share of its words known now (0–1), names and very common words counted as known. */
  known: number | null;
  /** The share it aims for; null for the original. */
  band: Band | null;
  tries: number;
  by: string | null;
  at: number | null;
  /** The owner's vocabulary has outgrown it: writing the part not read yet again is offered. */
  outgrown: boolean;
}

/** How far a chapter is read at one level: each level is read, and finished, on its own. */
export interface BookProgress {
  /** Chunks read at this level (a chunk skipped, or read at another level, isn't one). */
  read: number[];
  /** Where the reader was last. */
  chunk: number;
  /** When it was finished, and how many times. */
  doneAt: number | null;
  times: number;
  at: number;
}

/** A chapter in the library: names and figures only. */
export interface BookChapterListed {
  id: number;
  bookId: number;
  book: string;
  author: string | null;
  index: number;
  title: string;
  /** Chinese characters. */
  chars: number;
  chunks: number;
  /** Share of the original known when last measured (0–1). */
  known: number | null;
  prepped: boolean;
  annotated: boolean;
  /** Which rewrites are there. */
  levels: BookLevel[];
  progress: Partial<Record<BookLevel, BookProgress>>;
  at: number;
  updatedAt: number;
}

export interface BookChapterView extends BookChapterListed {
  sourceUrl: string | null;
  /** By chunk, then level (null where it isn't written), then paragraph, then sentence. */
  text: Array<Record<BookLevel, BookSentence[][] | null>>;
  marks: BookMark[];
  /** The levels it has now (lib/books.ts levelsFor). */
  offered: BookLevel[];
  state: Record<BookLevel, BookLevelState>;
  /** The original as the shared measure has it: names and common words not in the deck count as unknown. */
  rawKnown: number;
  /** Words counted as known for being very common, though they aren't in the deck. */
  common: string[];
  names: string[];
  /** The must-words, in the order to learn them. */
  teach: Array<{ word: string; pinyin: string | null; gloss: string | null; note: string | null; keep: boolean; count: number; inDeck: boolean; action: BookWordAction | null }>;
  /** Where they are filed. */
  list: string | null;
  questions: Array<{ zh: string; en: string }>;
  retells: Retell[];
  prefs: { level: BookLevel; mode: BookMode; repeats: boolean };
  /** Words whose cards were opened in it before. */
  tapped: string[];
  next: { id: number; title: string } | null;
  /** The app can write rewrites itself (a model key is set). */
  canWrite: boolean;
}

/** Where the app is in writing a level: a run of chunks, and the try at it. */
export interface BookRewriteStep {
  from: number;
  to: number;
  tries: number;
}

/** Something the owner did in the app (app/api/chongfuxi/activity.ts). */
export interface Activity {
  /** When (ms). */
  at: number;
  /** Where: "books", "clips", "tab"... */
  screen: string;
  /** What: "open", "card", "level"... */
  act: string;
  /** What it was in or on: "chapter:12", "episode:3". */
  item?: string;
  word?: string;
  /** A grammar pattern, as its note names it. */
  grammar?: string;
  /** The Chinese it stood in. */
  sentence?: string;
  level?: number;
  /** Time spent (ms). */
  ms?: number;
  detail?: Record<string, unknown>;
}
