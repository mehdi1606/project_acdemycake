/**
 * The live room. Members watch the host and chat or ask questions; the host gets a
 * studio (camera, microphone, screen, front/back camera, Go live, End). The join token
 * comes from our backend only (registered premium member, host or staff, near the start);
 * the LiveKit SDK is loaded from our own domain only when this page opens.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../components/LuxuryDashboardLayout';
import { extractApiError } from '../../services/api/error.utils';
import { JoinInfo, LiveCard, LiveRole, liveService, liveText } from '../../services/api/live.service';
import { all_routes } from '../router/all_routes';
import { ChatPayload, CHAT_TOPIC, LkParticipant, LkRoom, LkTrack, loadLiveKit, resolveLiveKitUrl } from './livekit';
import { Countdown, fmtWhen, serverNowMs, setServerNow, StatusPill, useIsArabic, useTick } from './LiveParts';
import './lives.css';

interface ChatLine {
  id: string;
  name: string;
  text: string;
  question: boolean;
  fromHost: boolean;
  mine: boolean;
}

type Phase = 'loading' | 'waiting' | 'connecting' | 'in' | 'left' | 'error';

const MAX_CHAT = 300;
const MAX_LINES = 200;

const roleOf = (p?: LkParticipant): string => {
  try { return p?.metadata ? String(JSON.parse(p.metadata).role || '') : ''; } catch { return ''; }
};

const LiveRoomPage: React.FC = () => {
  const { t } = useTranslation();
  const ar = useIsArabic();
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();

  const [live, setLive] = useState<LiveCard | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [err, setErr] = useState('');
  const [join, setJoin] = useState<JoinInfo | null>(null);
  const [hasVideo, setHasVideo] = useState(false);
  const [needsSound, setNeedsSound] = useState(false);
  const [viewers, setViewers] = useState(0);
  const [cam, setCam] = useState(false);
  const [mic, setMic] = useState(false);
  const [screen, setScreen] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [tab, setTab] = useState<'chat' | 'questions'>('chat');
  const [draft, setDraft] = useState('');
  const [asQuestion, setAsQuestion] = useState(false);
  const [busy, setBusy] = useState(false);

  const roomRef = useRef<LkRoom | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioBox = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastSent = useRef(0);
  const leaving = useRef(false);
  /** Read inside LiveKit event handlers, which outlive the render they were made in. */
  const roleRef = useRef<LiveRole | null>(null);
  useTick(1000);

  const isHost = join?.role === 'HOST' || (!!live?.isHost && !join);
  const txt = live ? liveText(live, ar) : { title: '', description: '' };

  // ── first load ─────────────────────────────────────────────────────────────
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

  // ── video on the stage ────────────────────────────────────────────────────
  const showTrack = useCallback((track?: LkTrack) => {
    const v = videoRef.current;
    if (!v) return;
    if (track) {
      track.attach(v);
      setHasVideo(true);
    } else {
      v.srcObject = null;
      setHasVideo(false);
    }
  }, []);

  /** Picks what to show: the host's screen share first, then their camera, else any video. */
  const refreshStage = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    if (roleRef.current === 'HOST') {
      const pubs = Array.from(room.localParticipant.trackPublications.values());
      const pick = pubs.find((p) => p.kind === 'video' && p.source === 'screen_share' && p.track)
        ?? pubs.find((p) => p.kind === 'video' && p.track);
      showTrack(pick?.track);
      return;
    }
    const remotes = Array.from(room.remoteParticipants.values());
    const hostP = remotes.find((p) => roleOf(p) === 'HOST');
    const pool = hostP ? [hostP] : remotes;
    let pick: LkTrack | undefined;
    for (const p of pool) {
      const pubs = Array.from(p.trackPublications.values());
      const s = pubs.find((x) => x.kind === 'video' && x.source === 'screen_share' && x.track && !x.isMuted)
        ?? pubs.find((x) => x.kind === 'video' && x.track && !x.isMuted);
      if (s?.track) { pick = s.track; break; }
    }
    showTrack(pick);
  }, [showTrack]);

  const countViewers = useCallback(() => {
    const room = roomRef.current;
    if (!room) return;
    setViewers(Array.from(room.remoteParticipants.values()).filter((p) => roleOf(p) === 'VIEWER').length
      + (roleRef.current === 'VIEWER' ? 1 : 0));
  }, []);

  // ── connect ────────────────────────────────────────────────────────────────
  const connect = useCallback(async () => {
    setErr('');
    setPhase('connecting');
    leaving.current = false;
    try {
      const info = await liveService.join(id);
      roleRef.current = info.role;
      setJoin(info);
      setLive(info.live);
      const LK = await loadLiveKit();
      const E = LK.RoomEvent;
      const room = new LK.Room({
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: { resolution: (LK.VideoPresets.h720 as { resolution: unknown }).resolution },
        publishDefaults: { simulcast: true },
      });
      roomRef.current = room;

      room.on(E.TrackSubscribed, (track: LkTrack) => {
        if (track.kind === 'audio' && audioBox.current) {
          const el = track.attach();
          audioBox.current.appendChild(el);
        }
        refreshStage();
      });
      room.on(E.TrackUnsubscribed, (track: LkTrack) => {
        track.detach().forEach((el) => el.remove());
        refreshStage();
      });
      room.on(E.TrackMuted, refreshStage);
      room.on(E.TrackUnmuted, refreshStage);
      room.on(E.LocalTrackPublished, refreshStage);
      room.on(E.LocalTrackUnpublished, refreshStage);
      room.on(E.ParticipantConnected, countViewers);
      room.on(E.ParticipantDisconnected, () => { countViewers(); refreshStage(); });
      room.on(E.AudioPlaybackStatusChanged, () => setNeedsSound(!room.canPlaybackAudio));
      room.on(E.DataReceived, (payload: Uint8Array, participant?: LkParticipant, _kind?: unknown, topic?: string) => {
        if (topic !== CHAT_TOPIC || !participant) return;
        try {
          const msg = JSON.parse(new TextDecoder().decode(payload)) as ChatPayload;
          const text = String(msg.text || '').slice(0, MAX_CHAT).trim();
          if (!text) return;
          setLines((ls) => [...ls, {
            id: `${Date.now()}-${Math.random()}`,
            name: participant.name || '—',
            text,
            question: msg.kind === 'question',
            fromHost: roleOf(participant) === 'HOST',
            mine: false,
          }].slice(-MAX_LINES));
        } catch { /* ignore malformed messages */ }
      });
      room.on(E.Disconnected, (reason?: unknown) => {
        if (leaving.current) return;
        setPhase('left');
        // DUPLICATE_IDENTITY: the same account opened the live elsewhere.
        if (reason === 2 || reason === 'DUPLICATE_IDENTITY') {
          setErr(t('lives.room.otherDevice', 'You opened this live on another device, so it closed here.'));
        }
      });

      await room.connect(resolveLiveKitUrl(info.url), info.token, { autoSubscribe: true });
      setNeedsSound(!room.canPlaybackAudio);
      setPhase('in');
      countViewers();
      refreshStage();
    } catch (e) {
      setErr(extractApiError(e, t('lives.room.connectFailed', 'Could not connect to the live. Check your connection and try again.')));
      setPhase('error');
    }
  }, [id, refreshStage, countViewers, t]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const card = await loadLive();
      if (!alive || !card) return;
      if (card.status === 'ENDED' || card.status === 'CANCELLED') { setPhase('left'); return; }
      if (serverNowMs() < new Date(card.joinOpensAt).getTime()) { setPhase('waiting'); return; }
      connect();
    })();
    return () => {
      alive = false;
      leaving.current = true;
      roomRef.current?.removeAllListeners();
      roomRef.current?.disconnect(true);
      roomRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Waiting room: connect by itself when the room opens.
  useEffect(() => {
    if (phase === 'waiting' && live && serverNowMs() >= new Date(live.joinOpensAt).getTime()) connect();
  });

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [lines, tab]);

  // ── host controls ──────────────────────────────────────────────────────────
  const local = () => roomRef.current?.localParticipant;

  const toggleCam = async () => {
    const lp = local(); if (!lp) return;
    try { await lp.setCameraEnabled(!cam, { facingMode: facing }); setCam(!cam); }
    catch (e) { setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.')); }
    refreshStage();
  };
  const toggleMic = async () => {
    const lp = local(); if (!lp) return;
    try { await lp.setMicrophoneEnabled(!mic); setMic(!mic); }
    catch (e) { setErr(t('lives.room.micBlocked', 'The microphone is blocked: allow it in your browser settings.')); }
  };
  const toggleScreen = async () => {
    const lp = local(); if (!lp) return;
    try { await lp.setScreenShareEnabled(!screen); setScreen(!screen); } catch { /* user closed the picker */ }
    refreshStage();
  };
  const flipCamera = async () => {
    const lp = local(); if (!lp || !cam) { setFacing((f) => (f === 'user' ? 'environment' : 'user')); return; }
    const next = facing === 'user' ? 'environment' : 'user';
    try {
      await lp.setCameraEnabled(false);
      await lp.setCameraEnabled(true, { facingMode: next });
      setFacing(next);
    } catch { setErr(t('lives.room.camBlocked', 'The camera is blocked: allow it in your browser settings.')); }
    refreshStage();
  };
  const goLive = async () => {
    setBusy(true); setErr('');
    try {
      const lp = local();
      if (lp && !cam) { await lp.setCameraEnabled(true, { facingMode: facing }); setCam(true); }
      if (lp && !mic) { await lp.setMicrophoneEnabled(true); setMic(true); }
      setLive(await liveService.goLive(id));
      refreshStage();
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

  const leave = () => {
    leaving.current = true;
    roomRef.current?.disconnect(true);
    roomRef.current = null;
    setPhase('left');
    setHasVideo(false);
  };

  const fullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.().catch(() => undefined);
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
    const payload: ChatPayload = { kind: question ? 'question' : 'chat', text };
    try {
      await lp.publishData(new TextEncoder().encode(JSON.stringify(payload)), { reliable: true, topic: CHAT_TOPIC });
      setLines((ls) => [...ls, {
        id: `${Date.now()}-me`, name: t('lives.room.you', 'You'), text, question, fromHost: isHost, mine: true,
      }].slice(-MAX_LINES));
      setDraft('');
      setAsQuestion(false);
    } catch { setErr(t('lives.room.sendFailed', 'Your message was not sent. Try again.')); }
  };

  const shownLines = useMemo(() => (tab === 'questions' ? lines.filter((l) => l.question) : lines), [lines, tab]);
  const questionCount = lines.filter((l) => l.question).length;

  // ── render ────────────────────────────────────────────────────────────────
  const stageMessage = () => {
    if (phase === 'loading' || phase === 'connecting') {
      return <><h2>{t('lives.room.connecting', 'Connecting…')}</h2></>;
    }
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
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
            <p>{t('lives.room.studioText', 'Turn on your camera and microphone to check them. Members already in the room see you as soon as your camera is on. Press Go live at the start: every member is told (staff only for a test live).')}</p>
          </>
        );
      }
      return (
        <>
          <h2>{t('lives.room.hostSoon', { name: live?.hostName ?? '', defaultValue: '{{name}} arrives soon' })}</h2>
          <p>{t('lives.room.hostSoonText', 'The live starts on the planned time. Stay here: the picture appears by itself.')}</p>
          {live && serverNowMs() < new Date(live.startAt).getTime() && <Countdown to={live.startAt} />}
        </>
      );
    }
    return null;
  };

  const msg = stageMessage();

  return (
    <LuxuryDashboardLayout>
      <div className="lv">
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

        <div className="lv-room">
          <div style={{ display: 'grid', gap: 12 }}>
            <div className="lv-stage" ref={stageRef}>
              <video ref={videoRef} autoPlay playsInline muted style={{ visibility: hasVideo ? 'visible' : 'hidden' }} />
              {msg && <div className="lv-stage__wait">{msg}</div>}
              {phase === 'in' && (
                <div className="lv-stage__hud">
                  <span className="lv-stage__viewers"><i className="isax isax-eye" aria-hidden="true" />{t('lives.room.watching', { count: viewers, defaultValue: '{{count}} watching' })}</span>
                  <button type="button" className="lv-btn lv-btn--ghost" onClick={fullscreen} aria-label={t('lives.room.fullscreen', 'Full screen')}>
                    <i className="isax isax-maximize-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              {phase === 'in' && needsSound && !isHost && (
                <button type="button" className="lv-btn lv-btn--gold lv-stage__sound"
                        onClick={() => roomRef.current?.startAudio().then(() => setNeedsSound(false)).catch(() => undefined)}>
                  <i className="isax isax-volume-high" aria-hidden="true" /> {t('lives.room.turnOnSound', 'Tap to turn on the sound')}
                </button>
              )}
              <div ref={audioBox} hidden />
            </div>

            {phase === 'in' && isHost && (
              <div className="lv-controls">
                <button type="button" className={`lv-btn lv-btn--ghost ${cam ? '' : 'is-off'}`} onClick={toggleCam}>
                  <i className={`isax ${cam ? 'isax-video' : 'isax-video-slash'}`} aria-hidden="true" /> {cam ? t('lives.room.camOn', 'Camera on') : t('lives.room.camOff', 'Camera off')}
                </button>
                <button type="button" className={`lv-btn lv-btn--ghost ${mic ? '' : 'is-off'}`} onClick={toggleMic}>
                  <i className={`isax ${mic ? 'isax-microphone-2' : 'isax-microphone-slash'}`} aria-hidden="true" /> {mic ? t('lives.room.micOn', 'Mic on') : t('lives.room.micOff', 'Mic off')}
                </button>
                <button type="button" className="lv-btn lv-btn--ghost" onClick={flipCamera}>
                  <i className="isax isax-refresh-2" aria-hidden="true" /> {facing === 'user' ? t('lives.room.backCam', 'Back camera') : t('lives.room.frontCam', 'Front camera')}
                </button>
                <button type="button" className={`lv-btn lv-btn--ghost ${screen ? 'is-off' : ''}`} onClick={toggleScreen}>
                  <i className="isax isax-monitor" aria-hidden="true" /> {screen ? t('lives.room.stopShare', 'Stop sharing') : t('lives.room.share', 'Share screen')}
                </button>
                <span className="lv-controls__spacer" />
                {live?.status !== 'LIVE' ? (
                  <button type="button" className="lv-btn lv-btn--live" disabled={busy} onClick={goLive}>{t('lives.room.goLive', 'Go live')}</button>
                ) : (
                  <button type="button" className="lv-btn lv-btn--gold" disabled={busy} onClick={endLive}>{t('lives.room.end', 'End the live')}</button>
                )}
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
            </div>
            <div className="lv-chat__list" ref={listRef} aria-live="polite">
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
