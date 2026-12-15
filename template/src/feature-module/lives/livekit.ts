/**
 * Loads the LiveKit browser SDK (public/vendor/livekit-client.umd.js, copied from
 * node_modules by scripts/copy-livekit.js) only when a live page opens, and describes
 * the small part of its API we use. It is not imported through webpack because its
 * typings need TypeScript 5, which the project's TS 4.4 build cannot parse.
 */

type Handler = (...args: any[]) => void;

export interface LkTrack {
  kind: 'audio' | 'video';
  source: string;
  attach(el?: HTMLMediaElement): HTMLMediaElement;
  detach(el?: HTMLMediaElement): HTMLMediaElement[];
}

export interface LkLocalTrack extends LkTrack {
  stop(): void;
}

export interface LkVideoPreset {
  width: number;
  height: number;
  encoding: { maxBitrate: number; maxFramerate?: number };
}

export interface LkTrackPublication {
  track?: LkTrack;
  kind: 'audio' | 'video';
  source: string;
  isMuted: boolean;
}

export interface LkParticipant {
  identity: string;
  name?: string;
  metadata?: string;
  isSpeaking: boolean;
  permissions?: { canPublish: boolean };
  trackPublications: Map<string, LkTrackPublication>;
}

export interface LkLocalParticipant extends LkParticipant {
  setCameraEnabled(enabled: boolean, options?: Record<string, unknown>, publishOptions?: Record<string, unknown>): Promise<unknown>;
  setMicrophoneEnabled(enabled: boolean, options?: Record<string, unknown>, publishOptions?: Record<string, unknown>): Promise<unknown>;
  setScreenShareEnabled(enabled: boolean): Promise<unknown>;
  isCameraEnabled: boolean;
  isMicrophoneEnabled: boolean;
  isScreenShareEnabled: boolean;
  publishData(data: Uint8Array, options?: { reliable?: boolean; topic?: string; destinationIdentities?: string[] }): Promise<void>;
}

export interface LkRoom {
  name: string;
  state: string;
  localParticipant: LkLocalParticipant;
  remoteParticipants: Map<string, LkParticipant>;
  canPlaybackAudio: boolean;
  connect(url: string, token: string, options?: Record<string, unknown>): Promise<void>;
  disconnect(stopTracks?: boolean): Promise<void>;
  startAudio(): Promise<void>;
  on(event: string, fn: Handler): LkRoom;
  off(event: string, fn: Handler): LkRoom;
  removeAllListeners(): LkRoom;
}

export interface LivekitClientGlobal {
  Room: new (options?: Record<string, unknown>) => LkRoom;
  RoomEvent: Record<string, string>;
  VideoPresets: Record<string, LkVideoPreset>;
  createLocalVideoTrack(options?: Record<string, unknown>): Promise<LkLocalTrack>;
}

declare global {
  interface Window {
    LivekitClient?: LivekitClientGlobal;
  }
}

let loading: Promise<LivekitClientGlobal> | null = null;

export function loadLiveKit(): Promise<LivekitClientGlobal> {
  if (window.LivekitClient) return Promise.resolve(window.LivekitClient);
  if (loading) return loading;
  loading = new Promise<LivekitClientGlobal>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = `${process.env.PUBLIC_URL || ''}/vendor/livekit-client.umd.js`;
    s.async = true;
    s.onload = () => (window.LivekitClient ? resolve(window.LivekitClient) : reject(new Error('LiveKit did not load')));
    s.onerror = () => { loading = null; reject(new Error('LiveKit did not load')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** The backend may give a site path ("/livekit"): turn it into a wss:// address on this site. */
export function resolveLiveKitUrl(url: string): string {
  if (/^wss?:\/\//i.test(url)) return url;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}${url.startsWith('/') ? url : `/${url}`}`;
}

export const CHAT_TOPIC = 'saralowe-chat';
/** Ask to join the stage (viewer → host) and the host's answer. */
export const STAGE_TOPIC = 'saralowe-stage';
/** Floating swans (everyone → everyone, best effort). */
export const REACT_TOPIC = 'saralowe-react';

export interface StagePayload {
  kind: 'request' | 'cancel' | 'declined';
}

/** A chat line or question sent in the room. The sender's name comes from LiveKit, never from the payload. */
export interface ChatPayload {
  kind: 'chat' | 'question';
  text: string;
  /** The same id the server keeps, so a line is never shown twice after a reconnect. */
  id?: string;
}
