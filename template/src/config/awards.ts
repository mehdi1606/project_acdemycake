/**
 * Awards a member can win (a challenge victory...), shown beside their name and on their profile,
 * on top of their level badge. The key comes from the server (users.awards).
 */
export interface AwardDefinition {
  key: string;
  image: string;
  titleKey: string;
  titleDefault: string;
  textKey: string;
  textDefault: string;
}

export const AWARDS: Record<string, AwardDefinition> = {
  'challenge-new-year-cake-2027-winner': {
    key: 'challenge-new-year-cake-2027-winner',
    image: '/assets/img/badge/challenge-2027-winner.webp',
    titleKey: 'awards.ny2027.title',
    titleDefault: 'Champion · New Year Cake Challenge 2027',
    textKey: 'awards.ny2027.text',
    textDefault: 'Winner of the New Year Cake Challenge 2027 at SARALÖWE Academy.',
  },
  'challenge-new-year-cake-2027-second': {
    key: 'challenge-new-year-cake-2027-second',
    image: '/assets/img/badge/challenge-2027-second.webp',
    titleKey: 'awards.ny2027second.title',
    titleDefault: 'Second place · New Year Cake Challenge 2027',
    textKey: 'awards.ny2027second.text',
    textDefault: 'Second place in the New Year Cake Challenge 2027 at SARALÖWE Academy.',
  },
  'challenge-new-year-cake-2027-third': {
    key: 'challenge-new-year-cake-2027-third',
    image: '/assets/img/badge/challenge-2027-third.webp',
    titleKey: 'awards.ny2027third.title',
    titleDefault: 'Third place · New Year Cake Challenge 2027',
    textKey: 'awards.ny2027third.text',
    textDefault: 'Third place in the New Year Cake Challenge 2027 at SARALÖWE Academy.',
  },
};

/** Known awards only, in the order they were won. */
export const knownAwards = (keys?: string[] | null): AwardDefinition[] =>
  (keys || []).map((k) => AWARDS[k]).filter((a): a is AwardDefinition => !!a);

export { badgeSrcSet as awardSrcSet } from './badges';
