import api from './axios.config';

/* Super admin platform monitoring. Every block may come back as { error } when that one check failed. */
export type Failed = { error: string };
export type Disk = { label: string; total: number; free: number; usedPercent: number };
export type ServerInfo = {
  os: string; cpus: number; load: number[]; cpuPercent?: number | null; processCpuPercent?: number | null;
  containerMemoryTotal?: number; containerMemoryFree?: number;
  hostMemoryTotal?: number; hostMemoryUsed?: number; hostSwapTotal?: number; hostSwapUsed?: number;
  hostUptimeSeconds?: number | null; disks: Disk[]; uploadsBytes?: number | null;
};
export type JvmInfo = {
  java: string; profile: string; startedAt: string; uptimeSeconds: number; heapUsed: number; heapMax: number;
  nonHeapUsed: number; threads: number; threadsPeak: number; gcCount: number; gcMillis: number;
};
export type DbInfo = {
  pingMs: number; version: string; sizeBytes: number; maxConnections: number;
  connections: { state: string; n: number }[]; longestQuerySeconds: number; migration: string;
  tables: { name: string; bytes: number; rows: number }[];
  pool?: { active: number; idle: number; waiting: number; max: number };
};
export type Service = { name: string; kind: 'external' | 'internal' | 'config'; ok: boolean; detail: string; ms?: number };
export type Backups = {
  mounted: boolean; count?: number; totalBytes?: number; latestAgeHours?: number; offsite?: boolean; error?: string;
  latest?: { name: string; bytes: number; at: string }[];
};
export type Window = { requests: number; clientErrors: number; serverErrors: number; avgMs: number; maxMs: number };
/** [minuteOrHourStartMillis, requests, 4xx, 5xx, avgMs] */
export type Point = [number, number, number, number, number];
export type Endpoint = { endpoint: string; count: number; avgMs: number; maxMs: number; clientErrors: number; serverErrors: number };
export type Traffic = {
  last5m: Window; last1h: Window; last24h: Window; series: Point[]; series24h: Point[];
  topEndpoints: Endpoint[]; slowEndpoints: Endpoint[];
  lastServerErrors: { at: number; method: string; path: string; status: number; ms: number }[]; sinceStart: number;
};
export type LogSummary = { kept: number; max: number; warn1h: number; error1h: number; warn24h: number; error24h: number };
export type Business = Record<string, number | null>;
export type Alert = { key: string; level: 'critical' | 'warning'; title: string; detail: string };
export type Snapshot = {
  at: string;
  server: ServerInfo | Failed; jvm: JvmInfo | Failed; database: DbInfo | Failed; services: Service[] | Failed;
  backups: Backups | Failed; traffic: Traffic | Failed; logs: LogSummary | Failed; business: Business | Failed;
  alerts: Alert[]; alertHistory: { at: string; level: string; title: string; detail: string }[]; superAdmins: number;
};
export type LogEntry = { seq: number; at: number; level: string; logger: string; thread: string; message: string; error: string | null };

export const isFailed = (x: unknown): x is Failed => !!x && typeof x === 'object' && 'error' in (x as object) && !Array.isArray(x);

export const monitoringService = {
  async snapshot(): Promise<Snapshot> {
    const r = await api.get<Snapshot>('/superadmin/monitoring');
    return r.data;
  },
  async logs(params: { level?: string; q?: string; limit?: number; before?: number }) {
    const r = await api.get<{ entries: LogEntry[]; series: number[][] }>('/superadmin/monitoring/logs', { params });
    return r.data;
  },
  async testAlert(): Promise<{ sentTo: number }> {
    const r = await api.post<{ sentTo: number }>('/superadmin/monitoring/test-alert');
    return r.data;
  },
};

export default monitoringService;
