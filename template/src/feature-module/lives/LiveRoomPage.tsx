/**
 * The live room.
 *  - Members watch the host in up to 1080p (4K when the host sends it), chat, ask questions,
 *    send floating swans, and can ask to join the host on stage.
 *  - The host gets a studio: a local camera preview before the start (nothing reaches members),
 *    Go live unlocks at the start time (the server checks it too), quality Full HD or 4K,
 *    front/back camera, screen share, the stage requests, and End.
 *  - One guest at a time: the host accepts a request and the SERVER grants that person camera and
 *    microphone through the LiveKit API; a browser can never give itself the right to publish.
 * The join token comes from our backend only; the LiveKit SDK is loaded from our own domain.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../services/api/error.utils';
import { JoinInfo, LiveCard, LiveRole, liveService, liveText } from '../../services/api/live.service';
import { all_routes } from '../router/all_routes';
import {
  ChatPayload, CHAT_TOPIC, LivekitClientGlobal, LkLocalTrack, LkParticipant, LkRoom, LkTrack, LkVideoPreset,
  loadLiveKit, REACT_TOPIC, resolveLiveKitUrl, StagePayload, STAGE_TOPIC,
} from './livekit';
import LiveQuestions from './LiveQuestions';
import { Countdown, fmtWhen, LvIcon, serverNowMs, setServerNow, StatusPill, useIsArabic, useTick } from './LiveParts';
import './lives.css';

interface ChatLine {
  id: string;
  name: string;
  text: string;
  question: boolean;
  fromHost: boolean;
  mine: boolean;
}

interface StageRequest {
  identity: string;
  name: string;
}

interface Swan {
  id: number;
  x: number;
  dur: number;
  scale: number;
  tilt: number;
}

type Phase = 'loading' | 'waiting' | 'connecting' | 'in' | 'left' | 'error';
type Quality = '1080' | '2160';

const MAX_CHAT = 300;
const MAX_LINES = 300;
const MAX_SWANS = 24;
const PUB = process.env.PUBLIC_URL || '';
/** The SARALÖWE toile swan, used as a mask so it can be painted champagne gold. */
const SWAN_URL = `${PUB}/assets/img/Graphics/Graphics%20Elements-20.svg`;

/** A chat line id the server accepts ([A-Za-z0-9_-], 8 to 64). */
const newLineId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const LINE_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** A list that follows new lines only while you are at the bottom, so you can scroll back and read. */
const useStickToBottom = (ref: { readonly current: HTMLElement | null }, count: number) => {
  const stick = useRef(true);
  const [unseen, setUnseen] = useState(false);
  const onScroll = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (stick.current) setUnseen(false);
  }, [ref]);
  const toBottom = useCallback(() => {
    stick.current = true;
    setUnseen(false);
    window.requestAnimationFrame(() => { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; });
  }, [ref]);
  useEffect(() => {
    if (stick.current) { const el = ref.current; if (el) el.scrollTop = el.scrollHeight; }
    else if (count > 0) setUnseen(true);
  }, [count, ref]);
  return { onScroll, toBottom, unseen };
};

const roleOf = (p?: LkParticipant): string => {
  try { return p?.metadata ? String(JSON.parse(p.metadata).role || '') : ''; } catch { return ''; }
};

const res = (p: LkVideoPreset) => ({ width: p.width, height: p.height, frameRate: 30 });

/** Host camera: Full HD as standard, 4K when asked; simulcast layers so every viewer gets what their link carries. */
const hostCapture = (LK: LivekitClientGlobal, q: Quality, facingMode: string) =>
  ({ resolution: res(q === '2160' ? LK.VideoPresets.h2160 : LK.VideoPresets.h1080), facingMode });
const hostPublish = (LK: LivekitClientGlobal, q: Quality) => ({
  simulcast: true,
  videoSimulcastLayers: q === '2160' ? [LK.VideoPresets.h720, LK.VideoPresets.h1080] : [LK.VideoPresets.h360, LK.VideoPresets.h720],
  videoEncoding: q === '2160' ? { maxBitrate: 10_000_000, maxFramerate: 30 } : { maxBitrate: 3_500_000, maxFramerate: 30 },
  screenShareEncoding: { maxBitrate: 3_000_000, maxFramerate: 15 },
  dtx: true,
  red: true,
});

const fmtLeft = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
};

const LiveRoomPage: React.FC = () => {
  const { t } = useTranslation();
  const ar = useIsArabic();
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();

  const [live, setLive] = useState<LiveCard | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [join, setJoin] = useState<JoinInfo | null>(null);
  const [hasVideo, setHasVideo] = useState(false);
  const [hasGuest, setHasGuest] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [needsSound, setNeedsSound] = useState(false);
  const [viewers, setViewers] = useState(0);
  const [cam, setCam] = useState(false);
  const [mic, setMic] = useState(false);
  const [screen, setScreen] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [quality, setQuality] = useState<Quality>(() => (localStorage.getItem('lv-quality') === '2160' ? '2160' : '1080'));
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [tab, setTab] = useState<'chat' | 'questions' | 'requests'>('chat');
  const [draft, setDraft] = useState('');
  const [asQuestion, setAsQuestion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requests, setRequests] = useState<StageRequest[]>([]);
  const [requested, setRequested] = useState(false);
  const [onStage, setOnStage] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [swans, setSwans] = useState<Swan[]>([]);

  const roomRef = useRef<LkRoom | null>(null);
  const lkRef = useRef<LivekitClientGlobal | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const mainVideo = useRef<HTMLVideoElement | null>(null);
  const guestVideo = useRef<HTMLVideoElement | null>(null);
  const audioBox = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const feedRef = useRef<HTMLOListElement | null>(null);
  const previewRef = useRef<LkLocalTrack | null>(null);
  const lastSent = useRef(0);
  const lastSwan = useRef(0);
  const swanSeq = useRef(0);
  const leaving = useRef(false);
  const publishing = useRef(false);
  const nativeFs = useRef(false);
  /** Read inside LiveKit event handlers, which outlive the render they were made in. */
  const roleRef = useRef<LiveRole | null>(null);
  const liveRef = useRef<LiveCard | null>(null);
  const qualityRef = useRef<Quality>(quality);
  const facingRef = useRef<'user' | 'environment'>(facing);
  useTick(1000);

  useEffect(() => { liveRef.current = live; }, [live]);
  useEffect(() => { qualityRef.current = quality; localStorage.setItem('lv-quality', quality); }, [quality]);
  useEffect(() => { facingRef.current = facing; }, [facing]);

  const isHost = join?.role === 'HOST' || (!!live?.isHost && !join);
  const isLive = live?.status === 'LIVE';
  const txt = live ? liveText(live, ar) : { title: '', description: '' };
  const startMs = live ? new Date(live.startAt).getTime() : 0;
  const goLiveLeft = startMs - serverNowMs();

  // ── load ───────────────────────────────────────────────────────────────────
  const loadLive = useCallback(async () => {
    try {
      const page = await liveService.page();
      setServerNow(page.serverNow);
      const card = await liveService.get(id);
      setLive(card);
      return card;
    } catch (e) {
      setErr(extractApiError(e));
      setPhase('error');
      return null;
    }
  }, [id]);

  // ── what is on the stage ───────────────────────────────────────────────────
  const attach = (el: HTMLVideoElement | null, track?: LkTrack) => {
    if (!el) return;
    if (track) track.attach(el);
    else el.srcObject = null;
  };

  const videoOf = (p?: LkParticipant): LkTrack | undefined => {
    if (!p) return undefined;
    const pubs = Array.from(p.trackPublications.values());
    return (pubs.find((x) => x.kind === 'video' && x.source === 'screen_share' && x.track && !x.isMuted)
      ?? pubs.find((x) => x.kind === 'video' && x.source === 'camera' && x.track && !x.isMuted)
      ?? pubs.find((x) => x.kind === 'video' && x.track && !x.isMuted))?.track;
  };

  /** Host on the main screen; the guest (if any) beside them, Instagram style. */
  const refreshStage = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const local = room.localParticipant;
    const remotes = Array.from(room.remoteParticipants.values());
    const iAmHost = roleRef.current === 'HOST';
    const hostTrack = iAmHost ? (videoOf(local) ?? previewRef.current ?? undefined) : videoOf(remotes.find((p) => roleOf(p) === 'HOST'));
    const guestP = roleOf(local) === 'GUEST' ? local : remotes.find((p) => roleOf(p) === 'GUEST');
    const guestTrack = videoOf(guestP);
    attach(mainVideo.current, hostTrack);
    attach(guestVideo.current, guestTrack);
    setHasVideo(!!hostTrack);
    setHasGuest(!!guestTrack);
    setGuestName(guestP?.name || '');
  }, []);

  /** Everyone in the room except the host (members, staff, the guest, and me if I am not the host). */
  const countViewers = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    const others = Array.from(room.remoteParticipants.values()).filter((p) => roleOf(p) !== 'HOST').length;
    setViewers(others + (roleRef.current === 'HOST' ? 0 : 1));
  }, []);

  // ── swans ─────────────────────────────────────────────────────────────────
  const spawnSwan = useCallback(() => {
    const swan: Swan = {
      id: ++swanSeq.current,
      x: Math.round(Math.random() * 46) - 23,
      dur: 2.6 + Math.random() * 1.2,
      scale: 0.7 + Math.random() * 0.55,
      tilt: Math.round(Math.random() * 24) - 12,
    };
    setSwans((list) => [...list.slice(-(MAX_SWANS - 1)), swan]);
    window.setTimeout(() => setSwans((list) => list.filter((s) => s.id !== swan.id)), swan.dur * 1000 + 100);
  }, []);

  const sendSwan = () => {
    spawnSwan();
    const lp = roomRef.current?.localParticipant;
    if (!lp || Date.now() - lastSwan.current < 250) return;
    lastSwan.current = Date.now();
    lp.publishData(new TextEncoder().encode('{"kind":"swan"}'), { reliable: false, topic: REACT_TOPIC }).catch(() => undefined);
  };

  // ── publishing (host after Go live, guest once the server allows it) ───────
  const stopPreview = () => {
    previewRef.current?.stop();
    previewRef.current = null;
  };

  const publishHost = useCallback(async () => {
    const room = roomRef.current;
    const LK = lkRef.current;
    if (!room || !LK || publishing.current) return;
    publishing.current = true;
    try {
      stopPreview();
      await room.localParticipant.setCameraEnabled(true, hostCapture(LK, qualityRef.current, facingRef.current), hostPublish(LK, qualityRef.current));
      setCam(true);
      await room.localParticipant.setMicrophoneEnabled(true);
      setMic(true);
    } catch {
      setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.'));
    } finally {
      publishing.current = false;
      refreshStage();
    }
  }, [refreshStage, t]);

  const publishGuest = useCallback(async () => {
    const room = roomRef.current;
    const LK = lkRef.current;
    if (!room || !LK) return;
    try {
      await room.localParticipant.setCameraEnabled(true, { resolution: res(LK.VideoPresets.h720), facingMode: 'user' },
        { simulcast: true, videoSimulcastLayers: [LK.VideoPresets.h360], videoEncoding: { maxBitrate: 1_700_000, maxFramerate: 30 } });
      setCam(true);
      await room.localParticipant.setMicrophoneEnabled(true);
      setMic(true);
    } catch {
      setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.'));
    }
    refreshStage();
  }, [refreshStage, t]);

  const stopLocalMedia = useCallback(async () => {
    const lp = roomRef.current?.localParticipant;
    if (!lp) return;
    try { await lp.setCameraEnabled(false); } catch { /* already gone */ }
    try { await lp.setMicrophoneEnabled(false); } catch { /* already gone */ }
    setCam(false); setMic(false);
    refreshStage();
  }, [refreshStage]);

  // ── connect ────────────────────────────────────────────────────────────────
  /** The server keeps the chat: after a call, a reload or a late arrival, every line comes back. */
  const loadChat = useCallback(() => {
    liveService.chat(id).then((hist) => {
      const you = t('lives.room.you', 'You');
      const past: ChatLine[] = hist.map((h) => ({
        id: h.clientId, name: h.mine ? you : h.name, text: h.text, question: h.question, fromHost: h.fromHost, mine: h.mine,
      }));
      const known = new Set(past.map((l) => l.id));
      setLines((ls) => [...past, ...ls.filter((l) => !known.has(l.id))].slice(-MAX_LINES));
    }).catch(() => undefined);
  }, [id, t]);

  const connect = useCallback(async () => {
    setErr('');
    setPhase('connecting');
    leaving.current = false;
    try {
      const info = await liveService.join(id);
      roleRef.current = info.role;
      setJoin(info);
      setLive(info.live);
      liveRef.current = info.live;
      const LK = await loadLiveKit();
      lkRef.current = LK;
      const E = LK.RoomEvent;
      const room = new LK.Room({
        // Each viewer receives the layer that fits the size of their video on screen and their connection.
        // pixelDensity 1: a Full HD screen gets 1080p, only a true 4K-wide picture pulls the 4K layer
        // (keeps the 1 Gbit/s link safe, see docs/LIVE.md).
        adaptiveStream: { pixelDensity: 1, pauseVideoInBackground: true },
        dynacast: true,
      });
      roomRef.current = room;

      room.on(E.TrackSubscribed, (track: LkTrack) => {
        if (track.kind === 'audio' && audioBox.current) audioBox.current.appendChild(track.attach());
        refreshStage();
      });
      room.on(E.TrackUnsubscribed, (track: LkTrack) => {
        track.detach().forEach((el) => { if (el.tagName === 'AUDIO') el.remove(); });
        refreshStage();
      });
      room.on(E.TrackMuted, refreshStage);
      room.on(E.TrackUnmuted, refreshStage);
      room.on(E.LocalTrackPublished, refreshStage);
      room.on(E.LocalTrackUnpublished, refreshStage);
      room.on(E.ParticipantConnected, () => { countViewers(); refreshStage(); });
      room.on(E.ParticipantDisconnected, (p: LkParticipant) => {
        setRequests((rs) => rs.filter((r) => r.identity !== p.identity));
        countViewers(); refreshStage();
      });
      room.on(E.ParticipantMetadataChanged, () => { countViewers(); refreshStage(); });
      room.on(E.ParticipantPermissionsChanged, (_prev: unknown, p: LkParticipant) => {
        if (p.identity !== room.localParticipant.identity) return;
        const can = !!room.localParticipant.permissions?.canPublish;
        if (roleRef.current === 'HOST') {
          if (can && liveRef.current?.status === 'LIVE') publishHost();
          return;
        }
        if (can) {
          setOnStage(true); setRequested(false);
          setNote(t('lives.room.youAreOnStage', 'You are on stage: everyone sees and hears you.'));
          publishGuest();
        } else {
          setOnStage(false);
          stopLocalMedia();
        }
        liveService.get(id).then(setLive).catch(() => undefined);
      });
      room.on(E.AudioPlaybackStatusChanged, () => setNeedsSound(!room.canPlaybackAudio));
      room.on(E.DataReceived, (payload: Uint8Array, participant?: LkParticipant, _kind?: unknown, topic?: string) => {
        if (!participant) return;
        let msg: Record<string, unknown>;
        try { msg = JSON.parse(new TextDecoder().decode(payload)); } catch { return; }
        if (topic === REACT_TOPIC) { if (msg.kind === 'swan') spawnSwan(); return; }
        if (topic === STAGE_TOPIC) {
          const kind = (msg as unknown as StagePayload).kind;
          if (roleRef.current === 'HOST') {
            if (kind === 'request') {
              setRequests((rs) => (rs.some((r) => r.identity === participant.identity) ? rs
                : [...rs, { identity: participant.identity, name: participant.name || '—' }]));
            } else if (kind === 'cancel') {
              setRequests((rs) => rs.filter((r) => r.identity !== participant.identity));
            }
          } else if (kind === 'declined' && roleOf(participant) === 'HOST') {
            setRequested(false);
            setNote(t('lives.room.declined', 'The chef cannot take you on stage right now. Keep asking your questions in the chat.'));
          }
          return;
        }
        if (topic !== CHAT_TOPIC) return;
        const chat = msg as unknown as ChatPayload;
        const text = String(chat.text || '').slice(0, MAX_CHAT).trim();
        if (!text) return;
        const lineId = typeof chat.id === 'string' && LINE_ID.test(chat.id) ? chat.id : newLineId();
        setLines((ls) => (ls.some((l) => l.id === lineId) ? ls : [...ls, {
          id: lineId,
          name: participant.name || '—',
          text,
          question: chat.kind === 'question',
          fromHost: roleOf(participant) === 'HOST',
          mine: false,
        }].slice(-MAX_LINES)));
      });
      room.on(E.Disconnected, (reason?: unknown) => {
        if (leaving.current) return;
        setPhase('left');
        if (reason === 2 || reason === 'DUPLICATE_IDENTITY') {
          setErr(t('lives.room.otherDevice', 'You opened this live on another device, so it closed here.'));
        }
      });

      await room.connect(resolveLiveKitUrl(info.url), info.token, { autoSubscribe: true });
      setNeedsSound(!room.canPlaybackAudio);
      setPhase('in');
      loadChat();
      countViewers();
      refreshStage();
      // Back in the room after a refresh: the host resumes the broadcast, the guest their camera.
      if (info.role === 'HOST' && info.live.status === 'LIVE') publishHost();
      if (info.role === 'GUEST') { setOnStage(true); publishGuest(); }
    } catch (e) {
      setErr(extractApiError(e, t('lives.room.connectFailed', 'Could not connect to the live. Check your connection and try again.')));
      setPhase('error');
    }
  }, [id, refreshStage, countViewers, publishHost, publishGuest, stopLocalMedia, spawnSwan, loadChat, t]);

  const disconnect = () => {
    leaving.current = true;
    stopPreview();
    roomRef.current?.removeAllListeners();
    roomRef.current?.disconnect(true);
    roomRef.current = null;
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const card = await loadLive();
      if (!alive || !card) return;
      if (card.status === 'ENDED' || card.status === 'CANCELLED') { setPhase('left'); return; }
      if (serverNowMs() < new Date(card.joinOpensAt).getTime()) { setPhase('waiting'); return; }
      connect();
    })();
    return () => { alive = false; disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Waiting room: connect by itself when the room opens.
  useEffect(() => {
    if (phase === 'waiting' && live && serverNowMs() >= new Date(live.joinOpensAt).getTime()) connect();
  });

  // Status and stage change while we watch (the host goes live, a guest comes on).
  useEffect(() => {
    if (phase !== 'in') return undefined;
    const tmr = window.setInterval(() => { liveService.get(id).then(setLive).catch(() => undefined); }, 20000);
    return () => window.clearInterval(tmr);
  }, [phase, id]);

  // The host's live started elsewhere (admin page) or the publish grant was missed: a fresh token carries it.
  useEffect(() => {
    if (phase !== 'in' || roleRef.current !== 'HOST' || !isLive || busy) return undefined;
    const tmr = window.setTimeout(() => {
      if (roomRef.current && !canPublishNow()) { disconnect(); connect(); }
    }, 6000);
    return () => window.clearTimeout(tmr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isLive, busy]);


  useEffect(() => {
    if (!note) return undefined;
    const tmr = window.setTimeout(() => setNote(''), 6000);
    return () => window.clearTimeout(tmr);
  }, [note]);

  // ── full screen (native where possible, CSS everywhere, e.g. iPhone) ────────
  const enterImmersive = () => {
    setImmersive(true);
    const el = stageRef.current;
    el?.requestFullscreen?.().then(() => { nativeFs.current = true; }).catch(() => undefined);
  };
  const exitImmersive = () => {
    setImmersive(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    nativeFs.current = false;
  };
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement && nativeFs.current) { nativeFs.current = false; setImmersive(false); } };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);
  useEffect(() => {
    if (!immersive) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') exitImmersive(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [immersive]);

  // ── host controls ──────────────────────────────────────────────────────────
  const local = () => roomRef.current?.localParticipant;
  const canPublishNow = () => !!roomRef.current?.localParticipant.permissions?.canPublish;

  const startPreview = async (face = facing, q = quality) => {
    const LK = lkRef.current;
    if (!LK) return;
    stopPreview();
    try {
      previewRef.current = await LK.createLocalVideoTrack(hostCapture(LK, q, face));
      setCam(true);
    } catch { setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.')); setCam(false); }
    refreshStage();
  };

  const toggleCam = async () => {
    const lp = local(); const LK = lkRef.current;
    if (!lp || !LK) return;
    if (isHost && !canPublishNow()) {
      if (cam) { stopPreview(); setCam(false); refreshStage(); } else startPreview();
      return;
    }
    try {
      const capture = isHost ? hostCapture(LK, quality, facing) : { resolution: res(LK.VideoPresets.h720), facingMode: facing };
      await lp.setCameraEnabled(!cam, capture, isHost ? hostPublish(LK, quality) : undefined);
      setCam(!cam);
    } catch { setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.')); }
    refreshStage();
  };
  const toggleMic = async () => {
    const lp = local(); if (!lp) return;
    try { await lp.setMicrophoneEnabled(!mic); setMic(!mic); }
    catch { setErr(t('lives.room.micBlocked', 'The microphone is blocked: allow it in your browser settings.')); }
  };
  const toggleScreen = async () => {
    const lp = local(); if (!lp) return;
    try { await lp.setScreenShareEnabled(!screen); setScreen(!screen); } catch { /* user closed the picker */ }
    refreshStage();
  };
  /** Restart the camera with new settings (front/back, quality), live or in preview. */
  const restartCamera = async (face: 'user' | 'environment', q: Quality) => {
    const lp = local(); const LK = lkRef.current;
    if (!lp || !LK || !cam) return;
    if (isHost && !canPublishNow()) { await startPreview(face, q); return; }
    try {
      await lp.setCameraEnabled(false);
      await lp.setCameraEnabled(true, isHost ? hostCapture(LK, q, face) : { resolution: res(LK.VideoPresets.h720), facingMode: face },
        isHost ? hostPublish(LK, q) : undefined);
    } catch { setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.')); }
    refreshStage();
  };
  const flipCamera = () => {
    const next = facing === 'user' ? 'environment' : 'user';
    setFacing(next);
    restartCamera(next, quality);
  };
  const changeQuality = (q: Quality) => {
    setQuality(q);
    restartCamera(facing, q);
  };

  const goLive = async () => {
    setBusy(true); setErr('');
    try {
      const card = await liveService.goLive(id);
      setLive(card);
      liveRef.current = card;
      if (canPublishNow()) {
        await publishHost();
      } else {
        // The server grants the publish right through LiveKit; if it does not arrive, reconnect with a fresh token.
        window.setTimeout(() => {
          if (!canPublishNow() && roomRef.current) { disconnect(); connect(); }
        }, 4000);
      }
    } catch (e) { setErr(extractApiError(e)); } finally { setBusy(false); }
  };
  const endLive = async () => {
    if (!window.confirm(t('lives.room.endConfirm', 'End the live for everyone?'))) return;
    setBusy(true);
    try {
      setLive(await liveService.end(id));
      leave();
    } catch (e) { setErr(extractApiError(e)); } finally { setBusy(false); }
  };

  // ── stage requests ─────────────────────────────────────────────────────────
  const hostIdentity = () => Array.from(roomRef.current?.remoteParticipants.values() ?? []).find((p) => roleOf(p) === 'HOST')?.identity;

  const sendStage = (kind: StagePayload['kind'], to: string) =>
    local()?.publishData(new TextEncoder().encode(JSON.stringify({ kind })), { reliable: true, topic: STAGE_TOPIC, destinationIdentities: [to] });

  const askToJoin = async () => {
    const host = hostIdentity();
    if (!host) { setNote(t('lives.room.hostNotHere', 'The chef is not in the room yet.')); return; }
    try {
      await sendStage('request', host);
      setRequested(true);
      setNote(t('lives.room.requestSent', 'Request sent. The chef will see it.'));
    } catch { setErr(t('lives.room.sendFailed', 'Your message was not sent. Try again.')); }
  };
  const cancelAsk = async () => {
    const host = hostIdentity();
    setRequested(false);
    if (host) sendStage('cancel', host)?.catch(() => undefined);
  };
  const accept = async (r: StageRequest) => {
    setBusy(true); setErr('');
    try {
      setLive(await liveService.inviteToStage(id, r.identity));
      setRequests((rs) => rs.filter((x) => x.identity !== r.identity));
    } catch (e) {
      setErr(extractApiError(e));
      setRequests((rs) => rs.filter((x) => x.identity !== r.identity));
    } finally { setBusy(false); }
  };
  const decline = (r: StageRequest) => {
    sendStage('declined', r.identity)?.catch(() => undefined);
    setRequests((rs) => rs.filter((x) => x.identity !== r.identity));
  };
  const removeGuest = async () => {
    setBusy(true);
    try { setLive(await liveService.leaveStage(id)); } catch (e) { setErr(extractApiError(e)); } finally { setBusy(false); }
  };

  const leave = () => {
    disconnect();
    setPhase('left');
    setHasVideo(false);
    setHasGuest(false);
    setImmersive(false);
  };

  // ── chat ───────────────────────────────────────────────────────────────────
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim().slice(0, MAX_CHAT);
    const lp = local();
    if (!text || !lp) return;
    if (Date.now() - lastSent.current < 1500) return;
    lastSent.current = Date.now();
    const question = asQuestion && !isHost;
    const lineId = newLineId();
    const payload: ChatPayload = { kind: question ? 'question' : 'chat', text, id: lineId };
    try {
      await lp.publishData(new TextEncoder().encode(JSON.stringify(payload)), { reliable: true, topic: CHAT_TOPIC });
      setLines((ls) => [...ls, {
        id: lineId, name: t('lives.room.you', 'You'), text, question, fromHost: isHost, mine: true,
      }].slice(-MAX_LINES));
      liveService.postChat(id, { clientId: lineId, kind: payload.kind, text }).catch(() => undefined);
      setDraft('');
      setAsQuestion(false);
      listScroll.toBottom();
      feedScroll.toBottom();
    } catch { setErr(t('lives.room.sendFailed', 'Your message was not sent. Try again.')); }
  };

  const shownLines = useMemo(() => (tab === 'questions' ? lines.filter((l) => l.question) : lines), [lines, tab]);
  const questionCount = lines.filter((l) => l.question).length;
  const listScroll = useStickToBottom(listRef, tab === 'requests' ? requests.length : shownLines.length);
  const feedScroll = useStickToBottom(feedRef, immersive ? lines.length : 0);
  useEffect(() => { listScroll.toBottom(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (immersive) feedScroll.toBottom(); }, [immersive]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── render pieces ─────────────────────────────────────────────────────────
  const stageMessage = () => {
    if (phase === 'loading' || phase === 'connecting') return <h2>{t('lives.room.connecting', 'Connecting…')}</h2>;
    if (phase === 'waiting' && live) {
      return (
        <>
          <h2>{t('lives.room.waitTitle', 'The room opens soon')}</h2>
          <p>{t('lives.room.waitText', 'Keep this page open: you will enter by yourself 15 minutes before the start.')}</p>
          <Countdown to={live.joinOpensAt} />
        </>
      );
    }
    if (phase === 'left') {
      return (
        <>
          <h2>{live?.status === 'ENDED' || live?.status === 'CANCELLED' ? t('lives.room.over', 'This live is over') : t('lives.room.leftTitle', 'You left the live')}</h2>
          <p>{t('lives.room.leftText', 'Thank you for being with us.')}</p>
          <div className="lv-stage__btns">
            {live && live.status !== 'ENDED' && live.status !== 'CANCELLED' && (
              <button type="button" className="lv-btn lv-btn--gold" onClick={connect}>{t('lives.room.rejoin', 'Join again')}</button>
            )}
            <Link to={all_routes.lives} className="lv-btn lv-btn--ghost">{t('lives.room.backToLives', 'All lives')}</Link>
          </div>
        </>
      );
    }
    if (phase === 'error') {
      return (
        <>
          <h2>{t('lives.room.errorTitle', 'You cannot enter right now')}</h2>
          <p>{err}</p>
          <div className="lv-stage__btns">
            <button type="button" className="lv-btn lv-btn--gold" onClick={connect}>{t('lives.room.retry', 'Try again')}</button>
            <Link to={all_routes.lives} className="lv-btn lv-btn--ghost">{t('lives.room.backToLives', 'All lives')}</Link>
          </div>
        </>
      );
    }
    if (phase === 'in' && !hasVideo) {
      if (isHost) {
        return (
          <>
            <h2>{t('lives.room.studioTitle', 'Your studio')}</h2>
            <p>{isLive
              ? t('lives.room.studioLive', 'You are live. Turn your camera on.')
              : t('lives.room.studioText2', 'Turn on your camera to check your picture: only you see it. Go live unlocks at the start time, and then every member is told.')}</p>
          </>
        );
      }
      return (
        <>
          <h2>{t('lives.room.hostSoon', { name: live?.hostName ?? '', defaultValue: '{{name}} arrives soon' })}</h2>
          <p>{t('lives.room.hostSoonText', 'The live starts on the planned time. Stay here: the picture appears by itself.')}</p>
          {live && serverNowMs() < startMs && <Countdown to={live.startAt} />}
        </>
      );
    }
    return null;
  };

  const msg = stageMessage();
  const swanStyle = { '--lv-swan': `url("${SWAN_URL}")` } as React.CSSProperties;

  const goLiveButton = !isLive ? (
    <button type="button" className="lv-btn lv-btn--live" disabled={busy || goLiveLeft > 0} onClick={goLive}
            title={goLiveLeft > 0 ? t('lives.room.goLiveLocked', 'Go live unlocks at the start time.') : undefined}>
      {goLiveLeft > 0
        ? t('lives.room.goLiveIn', { time: fmtLeft(goLiveLeft), defaultValue: 'Go live in {{time}}' })
        : t('lives.room.goLive', 'Go live')}
    </button>
  ) : (
    <button type="button" className="lv-btn lv-btn--gold" disabled={busy} onClick={endLive}>{t('lives.room.end', 'End the live')}</button>
  );

  const requestList = (compact: boolean) => (
    requests.length === 0 ? (
      !compact && <p className="lv-chat__empty">{t('lives.room.noRequests', 'Nobody has asked to join yet. Members tap "Ask to join" and appear here.')}</p>
    ) : (
      <div className={compact ? 'lv-req lv-req--compact' : 'lv-req'}>
        {(compact ? requests.slice(0, 1) : requests).map((r) => (
          <div key={r.identity} className="lv-req__row">
            <span className="lv-req__who"><span className="lv-avatar" aria-hidden="true">{r.name.charAt(0).toUpperCase()}</span>{r.name}</span>
            <span className="lv-req__btns">
              <button type="button" className="lv-btn lv-btn--gold" disabled={busy} onClick={() => accept(r)}>
                {hasGuest ? t('lives.room.swapGuest', 'Bring on stage (replaces the guest)') : t('lives.room.accept', 'Bring on stage')}
              </button>
              <button type="button" className="lv-btn lv-btn--line" onClick={() => decline(r)}>{t('lives.room.decline', 'Not now')}</button>
            </span>
          </div>
        ))}
        {compact && requests.length > 1 && <small>{t('lives.room.moreRequests', { count: requests.length - 1, defaultValue: '+{{count}} waiting' })}</small>}
      </div>
    )
  );

  const stageAction = !isHost && phase === 'in' && isLive && (
    onStage ? (
      <button type="button" className="lv-btn lv-btn--live" disabled={busy}
              onClick={() => { setBusy(true); liveService.leaveStage(id).then(setLive).catch((e) => setErr(extractApiError(e))).finally(() => setBusy(false)); }}>
        {t('lives.room.leaveStage', 'Leave the stage')}
      </button>
    ) : requested ? (
      <button type="button" className="lv-btn lv-btn--ghost" onClick={cancelAsk}>{t('lives.room.cancelAsk', 'Cancel my request')}</button>
    ) : (
      <button type="button" className="lv-btn lv-btn--ghost" onClick={askToJoin}>
        <i className="isax isax-user-add" aria-hidden="true" /> {t('lives.room.askToJoin', 'Ask to join')}
      </button>
    )
  );

  const swanButton = phase === 'in' && (
    <button type="button" className="lv-swan-btn" onClick={sendSwan} aria-label={t('lives.room.sendSwan', 'Send a swan')}>
      <span className="lv-swan-btn__mark" aria-hidden="true" />
    </button>
  );

  return (
    <LuxuryDashboardLayout>
      <div className="lv" style={swanStyle}>
        <div className="lv-room__top">
          <div>
            <h1>{txt.title || t('lives.title', 'Lives')}</h1>
            {live && <p>{t('lives.withHost', { name: live.hostName, defaultValue: 'With {{name}}' })} · {fmtWhen(live.startAt, ar)}</p>}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {live?.audience === 'STAFF' && <span className="lv-pill lv-pill--test">{t('lives.testBadge', 'Test · staff only')}</span>}
            {live && <StatusPill status={live.status} />}
            <button type="button" className="lv-btn lv-btn--line" onClick={() => { leave(); navigate(all_routes.lives); }}>
              {t('lives.room.leave', 'Leave')}
            </button>
          </div>
        </div>

        {err && phase === 'in' && <p className="lv__err" role="alert">{err}</p>}
        {note && phase === 'in' && !immersive && <p className="lv__note" role="status">{note}</p>}

        <div className="lv-room">
          <div style={{ display: 'grid', gap: 12, minWidth: 0 }}>
            <div className={`lv-stage ${hasGuest ? 'lv-stage--split' : ''} ${immersive ? 'lv-stage--immersive' : ''}`} ref={stageRef}>
              <div className="lv-stage__tiles">
                <div className="lv-tile">
                  <video ref={mainVideo} autoPlay playsInline muted style={{ visibility: hasVideo ? 'visible' : 'hidden' }} />
                  {hasGuest && live && <span className="lv-tile__name">{live.hostName}</span>}
                </div>
                <div className="lv-tile lv-tile--guest" hidden={!hasGuest}>
                  <video ref={guestVideo} autoPlay playsInline muted />
                  {hasGuest && <span className="lv-tile__name">{guestName}</span>}
                  {hasGuest && isHost && (
                    <button type="button" className="lv-tile__remove" disabled={busy} onClick={removeGuest}>
                      {t('lives.room.removeGuest', 'Remove from stage')}
                    </button>
                  )}
                </div>
              </div>

              {msg && <div className="lv-stage__wait">{msg}</div>}

              {phase === 'in' && (
                <div className="lv-stage__hud">
                  <span className="lv-stage__viewers"><i className="isax isax-eye" aria-hidden="true" />{t('lives.room.watching', { count: viewers, defaultValue: '{{count}} watching' })}</span>
                  {!immersive && (
                    <button type="button" className="lv-btn lv-btn--ghost" onClick={enterImmersive} aria-label={t('lives.room.fullscreen', 'Full screen')}>
                      <i className="isax isax-maximize-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}

              <div className="lv-swans" aria-hidden="true">
                {swans.map((s) => (
                  <span key={s.id} className="lv-swan"
                        style={{ '--x': `${s.x}px`, '--dur': `${s.dur}s`, '--scale': s.scale, '--tilt': `${s.tilt}deg` } as React.CSSProperties} />
                ))}
              </div>

              {phase === 'in' && needsSound && !isHost && (
                <button type="button" className="lv-btn lv-btn--gold lv-stage__sound"
                        onClick={() => roomRef.current?.startAudio().then(() => setNeedsSound(false)).catch(() => undefined)}>
                  <i className="isax isax-volume-high" aria-hidden="true" /> {t('lives.room.turnOnSound', 'Tap to turn on the sound')}
                </button>
              )}

              {/* Full screen: Instagram-style overlay. */}
              {immersive && phase === 'in' && (
                <div className="lv-ig">
                  <div className="lv-ig__top">
                    <div className="lv-ig__title">
                      <StatusPill status={live?.status ?? 'SCHEDULED'} />
                      <span>{txt.title}</span>
                    </div>
                    <button type="button" className="lv-ig__close" onClick={exitImmersive} aria-label={t('lives.room.exitFullscreen', 'Leave full screen')}>✕</button>
                  </div>

                  {isHost && (
                    <div className="lv-ig__tools">
                      <button type="button" className={`lv-ig__tool ${cam ? '' : 'is-off'}`} onClick={toggleCam}>
                        <span className="lv-ig__ico"><LvIcon name={cam ? 'cam' : 'camOff'} /></span>
                        <small>{cam ? t('lives.room.camOn', 'Camera on') : t('lives.room.camOff', 'Camera off')}</small>
                      </button>
                      {canPublishNow() && (
                        <button type="button" className={`lv-ig__tool ${mic ? '' : 'is-off'}`} onClick={toggleMic}>
                          <span className="lv-ig__ico"><LvIcon name={mic ? 'mic' : 'micOff'} /></span>
                          <small>{mic ? t('lives.room.micOn', 'Mic on') : t('lives.room.micOff', 'Mic off')}</small>
                        </button>
                      )}
                      <button type="button" className="lv-ig__tool" onClick={flipCamera}>
                        <span className="lv-ig__ico"><LvIcon name="flip" /></span>
                        <small>{facing === 'user' ? t('lives.room.backCam', 'Back camera') : t('lives.room.frontCam', 'Front camera')}</small>
                      </button>
                      {goLiveButton}
                    </div>
                  )}

                  {isHost && requests.length > 0 && <div className="lv-ig__requests">{requestList(true)}</div>}
                  {note && <p className="lv-ig__note" role="status">{note}</p>}

                  <div className="lv-ig__feedwrap">
                  <ol className="lv-ig__feed" aria-live="polite" ref={feedRef} onScroll={feedScroll.onScroll}>
                    {lines.map((l) => (
                      <li key={l.id} className={`${l.question ? 'is-q' : ''} ${l.fromHost ? 'is-host' : ''}`}>
                        <span className="lv-ig__avatar" aria-hidden="true">{l.name.charAt(0).toUpperCase()}</span>
                        <span className="lv-ig__bubble">
                          <b>{l.name}{l.fromHost && <em>{t('lives.room.hostTag', 'Chef')}</em>}{l.question && <em>{t('lives.room.questionTag', 'Question')}</em>}</b>
                          {l.text}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {feedScroll.unseen && (
                    <button type="button" className="lv-newmsg lv-newmsg--ig" onClick={feedScroll.toBottom}>
                      {t('lives.room.newMessages', 'New messages')} ↓
                    </button>
                  )}
                  </div>

                  <form className="lv-ig__bar" onSubmit={send}>
                    <input type="text" value={draft} maxLength={MAX_CHAT} onChange={(e) => setDraft(e.target.value)}
                           placeholder={asQuestion ? t('lives.room.askPlaceholder', 'Ask the chef…') : t('lives.room.commentPlaceholder', 'Add a comment…')}
                           aria-label={t('lives.room.write', 'Write a message…')} />
                    {!isHost && (
                      <button type="button" className={`lv-ig__q ${asQuestion ? 'is-on' : ''}`} onClick={() => setAsQuestion((v) => !v)}
                              aria-pressed={asQuestion} aria-label={t('lives.room.askChef', 'Ask the chef (shown in Questions)')}>?</button>
                    )}
                    {draft.trim() && <button type="submit" className="lv-ig__send">{t('lives.room.send', 'Send')}</button>}
                    {!isHost && !draft.trim() && stageAction}
                    {swanButton}
                  </form>
                </div>
              )}
              <div ref={audioBox} hidden />
            </div>

            {phase === 'in' && isHost && !immersive && (
              <div className="lv-controls">
                <button type="button" className={`lv-btn lv-btn--ghost ${cam ? '' : 'is-off'}`} onClick={toggleCam}>
                  <LvIcon name={cam ? 'cam' : 'camOff'} /> {cam ? t('lives.room.camOn', 'Camera on') : t('lives.room.camOff', 'Camera off')}
                </button>
                {canPublishNow() && (
                  <button type="button" className={`lv-btn lv-btn--ghost ${mic ? '' : 'is-off'}`} onClick={toggleMic}>
                    <LvIcon name={mic ? 'mic' : 'micOff'} /> {mic ? t('lives.room.micOn', 'Mic on') : t('lives.room.micOff', 'Mic off')}
                  </button>
                )}
                <button type="button" className="lv-btn lv-btn--ghost" onClick={flipCamera}>
                  <LvIcon name="flip" /> {facing === 'user' ? t('lives.room.backCam', 'Back camera') : t('lives.room.frontCam', 'Front camera')}
                </button>
                {canPublishNow() && (
                  <button type="button" className={`lv-btn lv-btn--ghost ${screen ? 'is-off' : ''}`} onClick={toggleScreen}>
                    <i className="isax isax-monitor" aria-hidden="true" /> {screen ? t('lives.room.stopShare', 'Stop sharing') : t('lives.room.share', 'Share screen')}
                  </button>
                )}
                <label className="lv-quality">
                  <span>{t('lives.room.quality', 'Quality')}</span>
                  <select value={quality} onChange={(e) => changeQuality(e.target.value as Quality)}>
                    <option value="1080">{t('lives.room.q1080', 'Full HD 1080p (recommended)')}</option>
                    <option value="2160">{t('lives.room.q2160', '4K (if your camera and connection allow)')}</option>
                  </select>
                </label>
                <span className="lv-controls__spacer" />
                {goLiveButton}
              </div>
            )}

            {phase === 'in' && !isHost && !immersive && (
              <div className="lv-controls">
                {stageAction}
                {onStage && (
                  <>
                    <button type="button" className={`lv-btn lv-btn--ghost ${cam ? '' : 'is-off'}`} onClick={toggleCam}>
                      <LvIcon name={cam ? 'cam' : 'camOff'} /> {cam ? t('lives.room.camOn', 'Camera on') : t('lives.room.camOff', 'Camera off')}
                    </button>
                    <button type="button" className={`lv-btn lv-btn--ghost ${mic ? '' : 'is-off'}`} onClick={toggleMic}>
                      <LvIcon name={mic ? 'mic' : 'micOff'} /> {mic ? t('lives.room.micOn', 'Mic on') : t('lives.room.micOff', 'Mic off')}
                    </button>
                  </>
                )}
                <span className="lv-controls__spacer" />
                {swanButton}
              </div>
            )}

            {txt.description && <p className="lv-card__desc">{txt.description}</p>}
          </div>

          <aside className="lv-chat" aria-label={t('lives.room.chat', 'Chat')}>
            <div className="lv-chat__tabs" role="tablist">
              <button role="tab" aria-selected={tab === 'chat'} className={tab === 'chat' ? 'is-on' : ''} onClick={() => setTab('chat')}>
                {t('lives.room.chat', 'Chat')}
              </button>
              <button role="tab" aria-selected={tab === 'questions'} className={tab === 'questions' ? 'is-on' : ''} onClick={() => setTab('questions')}>
                {t('lives.room.questions', 'Questions')} {questionCount > 0 && `(${questionCount})`}
              </button>
              {isHost && (
                <button role="tab" aria-selected={tab === 'requests'} className={tab === 'requests' ? 'is-on' : ''} onClick={() => setTab('requests')}>
                  {t('lives.room.requests', 'Stage')} {requests.length > 0 && `(${requests.length})`}
                </button>
              )}
            </div>
            <div className="lv-chat__listwrap">
            <div className="lv-chat__list" ref={listRef} aria-live="polite" onScroll={listScroll.onScroll}>
              {tab === 'requests' ? (
                <>
                  {hasGuest && (
                    <div className="lv-req__row lv-req__row--on">
                      <span className="lv-req__who">{t('lives.room.onStageNow', { name: guestName, defaultValue: '{{name}} is on stage' })}</span>
                      <button type="button" className="lv-btn lv-btn--line" disabled={busy} onClick={removeGuest}>{t('lives.room.removeGuest', 'Remove from stage')}</button>
                    </div>
                  )}
                  {!isLive && <p className="lv-chat__empty">{t('lives.room.requestsAfterLive', 'Requests open once you are live.')}</p>}
                  {isLive && requestList(false)}
                </>
              ) : (<>
                {tab === 'questions' && live && <LiveQuestions liveId={id} startAt={live.startAt} compact />}
                {shownLines.length === 0 ? (
                <p className="lv-chat__empty">{tab === 'questions'
                  ? t('lives.room.noQuestions', 'No question yet. Tick "Ask the chef" to send yours.')
                  : t('lives.room.noChat', 'Say hello to everyone.')}</p>
              ) : shownLines.map((l) => (
                <div key={l.id} className={`lv-msg ${l.question ? 'lv-msg--q' : ''} ${l.fromHost ? 'lv-msg--host' : ''}`}>
                  <b>{l.name}{l.fromHost && <span className="lv-msg__tag">{t('lives.room.hostTag', 'Chef')}</span>}{l.question && <span className="lv-msg__tag">{t('lives.room.questionTag', 'Question')}</span>}</b>
                  {l.text}
                </div>
              ))}
              </>)}
            </div>
            {listScroll.unseen && tab !== 'requests' && (
              <button type="button" className="lv-newmsg" onClick={listScroll.toBottom}>
                {t('lives.room.newMessages', 'New messages')} ↓
              </button>
            )}
            </div>
            <form className="lv-chat__form" onSubmit={send}>
              <div>
                <input type="text" value={draft} maxLength={MAX_CHAT} disabled={phase !== 'in'}
                       onChange={(e) => setDraft(e.target.value)}
                       placeholder={phase === 'in' ? t('lives.room.write', 'Write a message…') : t('lives.room.chatClosed', 'The chat opens with the room')}
                       aria-label={t('lives.room.write', 'Write a message…')} />
                <button type="submit" className="lv-btn lv-btn--gold" disabled={phase !== 'in' || !draft.trim()}>
                  {t('lives.room.send', 'Send')}
                </button>
              </div>
              {!isHost && (
                <label>
                  <input type="checkbox" checked={asQuestion} onChange={(e) => setAsQuestion(e.target.checked)} disabled={phase !== 'in'} />
                  {t('lives.room.askChef', 'Ask the chef (shown in Questions)')}
                </label>
              )}
            </form>
          </aside>
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default LiveRoomPage;
