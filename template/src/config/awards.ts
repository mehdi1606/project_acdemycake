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
};

/** Known awards only, in the order they were won. */
export const knownAwards = (keys?: string[] | null): AwardDefinition[] =>
  (keys || []).map((k) => AWARDS[k]).filter((a): a is AwardDefinition => !!a);

export { badgeSrcSet as awardSrcSet } from './badges';
