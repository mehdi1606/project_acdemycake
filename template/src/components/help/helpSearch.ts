import { HELP_ARTICLES, HelpArticle } from './helpArticles';

/**
 * Lower-case, strip French accents and Arabic diacritics/tatweel, and fold the
 * Arabic letter variants people type interchangeably (أ إ آ → ا, ى → ي, ة → ه).
 */
export const normalize = (s: string): string =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** Words too common to tell articles apart. */
const STOP = new Set(normalize(
  'the a an i my me is it to of in on and or how do does can what why where when with for ' +
  'le la les un une de des du je mon ma mes est et ou comment pourquoi ou quand avec pour pas ne ' +
  'في من على الى عن ما ماذا كيف لماذا هل انا ديال ديالي واش علاش كيفاش فين شنو اش و ف ب ' +
  'wach 3lach kifach fin chno dyal dyali',
).split(' '));

interface Indexed { a: HelpArticle; keys: string; title: string; body: string }

let INDEX: Indexed[] | null = null;
const index = (): Indexed[] => {
  if (INDEX) return INDEX;
  INDEX = HELP_ARTICLES.map((a) => ({
    a,
    keys: ` ${normalize(a.keys)} `,
    title: ` ${normalize(Object.values(a.title).join(' '))} `,
    body: ` ${normalize([...a.steps, ...(a.note ? [a.note] : [])].flatMap((x) => Object.values(x)).join(' '))} `,
  }));
  return INDEX;
};

const hit = (hay: string, w: string): number => {
  if (hay.includes(` ${w} `)) return 1;          // whole word
  if (w.length >= 4 && hay.includes(w)) return 0.6; // part of a longer word (vidéos, الفيديوهات)
  if (w.length >= 5 && hay.includes(` ${w.slice(0, -1)}`)) return 0.4; // plural / small typo at the end
  return 0;
};

/** Articles matching a free-text question, best first. */
export const searchHelp = (query: string, limit = 6): HelpArticle[] => {
  const words = normalize(query).split(' ').filter((w) => w.length > 1 && !STOP.has(w));
  if (!words.length) return [];
  const scored = index()
    .map((x) => {
      let score = 0;
      let matched = 0;
      for (const w of words) {
        const s = hit(x.keys, w) * 3 + hit(x.title, w) * 2 + hit(x.body, w);
        if (s > 0) matched++;
        score += s;
      }
      // Reward articles that cover more of the question's words.
      score *= 0.5 + matched / words.length;
      return { a: x.a, score };
    })
    .filter((x) => x.score >= 1)
    .sort((p, q) => q.score - p.score);
  return scored.slice(0, limit).map((x) => x.a);
};

/** Articles to show first on the current page. */
export const suggestFor = (pathname: string, member: boolean, signedIn: boolean): HelpArticle[] => {
  const onPage = HELP_ARTICLES.filter((a) => a.pages?.some((p) => pathname.startsWith(p)));
  const base = signedIn
    ? member
      ? ['continue-progress', 'video-not-playing', 'live-book', 'certificate']
      : ['how-subscribe', 'course-locked', 'live-book', 'paid-still-locked']
    : ['verify-email', 'forgot-password', 'how-subscribe', 'live-book'];
  const out: HelpArticle[] = [];
  for (const a of [...onPage, ...base.map((id) => HELP_ARTICLES.find((x) => x.id === id)!)]) {
    if (a && !out.includes(a)) out.push(a);
  }
  return out.slice(0, 4);
};
