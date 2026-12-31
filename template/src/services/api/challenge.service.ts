import api from './axios.config';
import { API_URL } from '../../environment';

/** Phases come from the server clock, never from the visitor's device. */
export type ChallengePhase = 'UPCOMING' | 'SUBMISSIONS' | 'BETWEEN' | 'VOTING' | 'TALLYING' | 'RESULTS' | 'CLOSED';
export type EntryStatus = 'PENDING' | 'APPROVED' | 'CHANGES_REQUESTED' | 'REJECTED' | 'DISQUALIFIED';

export interface ChallengeView {
  slug: string;
  phase: ChallengePhase;
  serverNow: string;
  submissionsOpenAt: string;
  submissionsCloseAt: string;
  votingOpenAt: string;
  votingCloseAt: string;
  resultsAt: string;
  bannerUntil: string;
  minPhotos: number;
  maxPhotos: number;
  minVoters: number;
  /** Votes each person may cast (one per cake). */
  votesPerPerson: number;
  registrations: number;
  approvedEntries: number;
  totalVotes: number;
  voters: number;
}

export interface EntryCard {
  id: string;
  title: string;
  description?: string;
  photos: string[];
  authorName: string;
  authorAvatar?: string;
  /** Opens the author's member profile. */
  authorId?: string;
  points: number;
  voters: number;
  rank: number;
  eligible: boolean;
  approvedAt?: string;
}

export interface MyEntry {
  id: string;
  title: string;
  description?: string;
  photos: string[];
  certified: boolean;
  publicationConsent: boolean;
  status: EntryStatus;
  adminNote?: string;
  updatedAt?: string;
}

export interface MyStatus {
  registered: boolean;
  emailVerified: boolean;
  role: string;
  canEnter: boolean;
  entry: MyEntry | null;
  votedEntryIds: string[];
  /** Votes already cast in this challenge (final) and the allowance. */
  votesUsed: number;
  votesLimit: number;
}

export interface SaveEntry {
  title: string;
  description?: string;
  photos: string[];
  certified: boolean;
  publicationConsent: boolean;
}

/** A registered member, with or without photos sent ("NONE" = nothing sent yet). */
export interface AdminRegistration {
  userId: string;
  userName: string;
  userEmail: string;
  userPhone?: string;
  avatarUrl?: string;
  registeredAt: string;
  entryStatus: 'NONE' | EntryStatus | string;
  photos: number;
}

export interface AdminEntry extends Omit<MyEntry, 'updatedAt'> {
  createdAt: string;
  updatedAt?: string;
  userId: string;
  userName: string;
  userEmail: string;
  userCreatedAt?: string;
  points: number;
  voters: number;
  rank: number;
  flaggedVotes: number;
}

export interface AdminVote {
  id: string;
  voterName: string;
  voterEmail: string;
  voterRole: string;
  points: number;
  accountCreatedAt?: string;
  newAccount: boolean;
  emailVerified: boolean;
  ipAddress?: string;
  sameIpVotes: number;
  voided: boolean;
  voidedReason?: string;
  createdAt: string;
  /** Guest vote whose email link was not clicked yet: not counted. */
  pending?: boolean;
}

/**
 * A vote or a status check, the same for accounts and guests. CHALLENGE means nothing was counted yet:
 * the server wants a proof of work first (the service solves it and sends the vote again).
 */
export interface VoteResult {
  status: 'VOTED' | 'PENDING' | 'ALREADY_VOTED' | 'STATUS' | 'CHALLENGE';
  votedEntryIds: string[];
  votesUsed: number;
  votesLimit: number;
  email?: string | null;
  challengeToken?: string | null;
  challengeDifficulty?: number | null;
}
interface ChallengeAnswer { challengeToken: string; challengeSolution: string }

const leadingZeroBits = (h: Uint8Array, bits: number) => {
  const full = bits >> 3, rest = bits & 7;
  for (let i = 0; i < full; i++) if (h[i] !== 0) return false;
  return rest === 0 || h[full] >> (8 - rest) === 0;
};

/** Finds n so that SHA-256(token + ":" + n) starts with `bits` zero bits (about a second; Web Crypto, no library). */
export const solveVoteChallenge = async (token: string, bits: number): Promise<string> => {
  const enc = new TextEncoder();
  const batch = 512;
  for (let start = 0; ; start += batch) {
    const hashes = await Promise.all(Array.from({ length: batch }, (_, i) =>
      crypto.subtle.digest('SHA-256', enc.encode(`${token}:${start + i}`))));
    const hit = hashes.findIndex((h) => leadingZeroBits(new Uint8Array(h), bits));
    if (hit >= 0) return String(start + hit);
  }
};

/** Sends a vote; if the server asks for a proof of work, solves it and sends the vote once more. */
const withChallenge = async (send: (answer?: ChallengeAnswer) => Promise<VoteResult>, onChecking?: () => void): Promise<VoteResult> => {
  let r = await send();
  for (let tries = 0; r.status === 'CHALLENGE' && r.challengeToken && tries < 2; tries++) {
    onChecking?.();
    const challengeSolution = await solveVoteChallenge(r.challengeToken, r.challengeDifficulty ?? 17);
    r = await send({ challengeToken: r.challengeToken, challengeSolution });
  }
  return r;
};
export interface ConfirmVoteResult { status: 'CONFIRMED' | 'ALREADY_CONFIRMED'; entryId: string; cakeTitle: string }

export interface CampaignStatus {
  key: string;
  status: 'IDLE' | 'SENDING' | 'DONE';
  audience: number;
  sent: number;
  failed: number;
  skipped: number;
  sentLast24h: number;
  dailyCap: number;
}

// The axios interceptor unwraps { success, data } into response.data.
const d = <T,>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export const challengeService = {
  current: () => d<ChallengeView | null>(api.get('/public/challenges/current')),
  view: (slug: string) => d<ChallengeView>(api.get(`/public/challenges/${slug}`)),
  gallery: (slug: string) => d<EntryCard[]>(api.get(`/public/challenges/${slug}/entries`)),
  entry: (slug: string, id: string) => d<EntryCard>(api.get(`/public/challenges/${slug}/entries/${id}`)),
  /** Links to share: they show the cake's photo in WhatsApp / Facebook previews, then open the page. */
  shareUrl: (slug: string, entryId?: string) =>
    entryId ? `${API_URL}/public/challenges/${slug}/entries/${entryId}/share` : `${API_URL}/public/challenges/${slug}/share`,

  campaignStatus: (key: string) => d<CampaignStatus>(api.get(`/admin/campaigns/${key}/status`)),
  campaignPreview: (key: string) => api.get(`/admin/campaigns/${key}/preview`, { responseType: 'text', transformResponse: (x) => x }).then((r) => r.data as unknown as string),
  campaignTest: (key: string) => d<string>(api.post(`/admin/campaigns/${key}/test`)),
  campaignLaunch: (key: string) => d<CampaignStatus>(api.post(`/admin/campaigns/${key}/launch`)),

  me: (slug: string) => d<MyStatus>(api.get(`/challenges/${slug}/me`)),
  register: (slug: string) => d<MyStatus>(api.post(`/challenges/${slug}/register`)),
  uploadPhoto: (slug: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return d<string>(api.post(`/challenges/${slug}/photos`, form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  saveEntry: (slug: string, body: SaveEntry) => d<MyStatus>(api.put(`/challenges/${slug}/entry`, body)),
  /** An account's vote: final, 3 per challenge on every device. */
  vote: (slug: string, entryId: string, onChecking?: () => void) =>
    withChallenge((answer) => d<VoteResult>(api.post(`/challenges/${slug}/entries/${entryId}/vote`, answer ?? {})), onChecking),
  /** Vote without an account (first name, last name, email, not verified): it counts at once. */
  guestVote: (slug: string, entryId: string, body: { firstName: string; lastName: string; email: string; website?: string },
              onChecking?: () => void) =>
    withChallenge((answer) => d<VoteResult>(api.post(`/public/challenges/${slug}/entries/${entryId}/guest-vote`, { ...body, ...answer })), onChecking),
  /** A guest's votes used and left (the server recognises the browser by its HttpOnly cookie). */
  guestStatus: (slug: string) => d<VoteResult>(api.get(`/public/challenges/${slug}/guest-status`)),
  confirmVote: (token: string) => d<ConfirmVoteResult>(api.post('/public/challenges/votes/confirm', { token })),

  adminEntries: (slug: string) => d<AdminEntry[]>(api.get(`/admin/challenges/${slug}/entries`)),
  adminRegistrations: (slug: string) => d<AdminRegistration[]>(api.get(`/admin/challenges/${slug}/registrations`)),
  setStatus: (slug: string, entryId: string, status: EntryStatus, note?: string) =>
    d<AdminEntry>(api.put(`/admin/challenges/${slug}/entries/${entryId}/status`, { status, note })),
  adminVotes: (slug: string, entryId: string) => d<AdminVote[]>(api.get(`/admin/challenges/${slug}/entries/${entryId}/votes`)),
  voidVote: (voteId: string, voided: boolean, reason?: string) =>
    d<void>(api.put(`/admin/challenges/votes/${voteId}`, { voided, reason })),
};
