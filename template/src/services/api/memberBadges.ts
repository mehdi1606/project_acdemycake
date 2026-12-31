/**
 * Real badges for the people shown on a page (community, reviews, chat).
 *
 * Components ask for one member each; the requests made in the same moment are
 * grouped into a single call to /members/badges, and answers are kept for the
 * session. Visitors who are not signed in keep the role badge (the API is members-only).
 */
import { useEffect, useState } from 'react';
import api from './axios.config';
import { BADGES, BadgeDefinition, getBadgeFromRole } from '../../config/badges';
import { useAppSelector } from '../../core/redux/hooks';

type Entry = { badgeId: number; earned: boolean; awards?: string[] };

const cache = new Map<string, Entry | null>();
const waiting = new Map<string, Array<(e: Entry | null) => void>>();
let queue = new Set<string>();
let timer: number | undefined;

function flush() {
  const ids = Array.from(queue);
  queue = new Set();
  timer = undefined;
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    api.get<Record<string, Entry>>('/members/badges', { params: { ids: chunk.join(',') } })
      .then((r) => {
        const data = r.data || {};
        chunk.forEach((id) => settle(id, data[id] ?? null));
      })
      .catch(() => chunk.forEach((id) => settle(id, null)));
  }
}

function settle(id: string, e: Entry | null) {
  cache.set(id, e);
  (waiting.get(id) || []).forEach((cb) => cb(e));
  waiting.delete(id);
}

function request(id: string, cb: (e: Entry | null) => void) {
  if (cache.has(id)) { cb(cache.get(id) ?? null); return; }
  const list = waiting.get(id);
  if (list) { list.push(cb); return; }
  waiting.set(id, [cb]);
  queue.add(id);
  if (timer === undefined) timer = window.setTimeout(flush, 40);
}

/** Awards the member won (e.g. a challenge winner badge); empty while loading or for visitors. */
export function useMemberAwards(userId?: string | null): string[] {
  const signedIn = useAppSelector((s) => s.auth.isAuthenticated);
  const [entry, setEntry] = useState<Entry | null>(() => (userId && cache.get(String(userId))) || null);
  useEffect(() => {
    if (!userId || !signedIn) return;
    let alive = true;
    request(String(userId), (e) => { if (alive) setEntry(e); });
    return () => { alive = false; };
  }, [userId, signedIn]);
  return entry?.awards ?? [];
}

/** The member's real badge (falls back to the role badge while loading or when unknown). */
export function useMemberBadge(userId?: string | null, role?: string | null): BadgeDefinition {
  const signedIn = useAppSelector((s) => s.auth.isAuthenticated);
  const [entry, setEntry] = useState<Entry | null>(() => (userId && cache.get(String(userId))) || null);

  useEffect(() => {
    if (!userId || !signedIn) return;
    let alive = true;
    request(String(userId), (e) => { if (alive) setEntry(e); });
    return () => { alive = false; };
  }, [userId, signedIn]);

  if (entry && entry.badgeId >= 1 && entry.badgeId <= BADGES.length) return BADGES[entry.badgeId - 1];
  return getBadgeFromRole(role);
}
