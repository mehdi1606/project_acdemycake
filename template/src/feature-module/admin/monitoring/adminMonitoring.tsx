/**
 * Super admin: platform monitoring. Server, Java process, database, services, backups, traffic,
 * today's business, alerts and a live log viewer. Refreshes every 30 seconds while open.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import { useAppSelector } from '../../../core/redux/hooks';
import { extractApiError } from '../../../services/api/error.utils';
import monitoringService, {
  Backups, Business, DbInfo, isFailed, JvmInfo, LogEntry, LogSummary, Point, ServerInfo, Service, Snapshot, Traffic,
} from '../../../services/api/monitoring.service';
import '../challenge/adminChallenge.css';
import './adminMonitoring.css';

/* ── formatting ─────────────────────────────────────────────────────────────────────────── */
const nf = (n: number | null | undefined, d = 0) =>
  n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const bytes = (b: number | null | undefined) => {
  if (b == null) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0, v = b;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`;
};
const dur = (s: number | null | undefined) => {
  if (s == null) return '—';
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
};
const clock = (ms: number | string) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const stamp = (ms: number | string) => new Date(ms).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const pct = (used?: number, total?: number) => (used == null || !total ? null : Math.round((used * 1000) / total) / 10);
const tone = (p: number | null | undefined, warn = 75, bad = 90) => (p == null ? '' : p >= bad ? 'is-bad' : p >= warn ? 'is-warn' : 'is-ok');

/** Alert titles come from the server in English; show them in the reader's language. */
const useAlertTitle = () => {
  const { t } = useTranslation();
  return (title: string) => {
    const down = / is down$/.exec(title);
    if (down) return t('mon.alertT.down', '{{name}} is down', { name: title.slice(0, down.index) });
    return t(`mon.alertT.${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`, title);
  };
};

/* ── small pieces ──────────────────────────────────────────────────────────────────────── */
const Bar: React.FC<{ label: string; value: number | null; note?: string; warn?: number; bad?: number }> = ({ label, value, note, warn, bad }) => (
  <div className="mon-bar">
    <div className="mon-bar__top"><span>{label}</span><strong>{value == null ? '—' : `${value}%`}</strong></div>
    <div className={`mon-bar__track ${tone(value, warn, bad)}`}><span style={{ width: `${Math.min(100, value ?? 0)}%` }} /></div>
    {note && <small>{note}</small>}
  </div>
);

const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode }> = ({ k, v }) => (
  <div className="mon-row"><span>{k}</span><strong>{v}</strong></div>
);

const Panel: React.FC<{ icon: string; title: string; extra?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ icon, title, extra, className, children }) => (
  <section className={`mon-panel ${className || ''}`}>
    <div className="mon-panel__head">
      <h2><i className={`isax ${icon}`} /> {title}</h2>
      {extra}
    </div>
    {children}
  </section>
);

const Broken: React.FC<{ what: unknown }> = ({ what }) => {
  const { t } = useTranslation();
  return <p className="mon-broken"><i className="isax isax-danger" /> {t('mon.checkFailed', 'This check failed')}: {isFailed(what) ? what.error : ''}</p>;
};

/* ── traffic chart (requests per minute or hour, server errors in red) ─────────────────── */
const TrafficChart: React.FC<{ points: Point[]; hourly: boolean }> = ({ points, hourly }) => {
  const { t } = useTranslation();
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 180, P = 26;
  const max = Math.max(1, ...points.map((p) => p[1]));
  const bw = (W - P) / Math.max(1, points.length);
  const y = (v: number) => H - 18 - (v / max) * (H - 30);
  // average response time on its own scale, so the line shows the shape of the slowness
  const maxAvg = Math.max(1, ...points.map((p) => p[4]));
  const avgLine = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${P + i * bw + bw / 2},${H - 18 - (p[4] / maxAvg) * (H - 30)}`).join(' ');
  const h = hover == null ? null : points[hover];
  return (
    <div className="mon-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={t('mon.trafficChart', 'Requests over time')}
           onMouseLeave={() => setHover(null)}>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={P} x2={W} y1={y(max * f)} y2={y(max * f)} className="mon-chart__grid" />
            <text x={0} y={y(max * f) + 4} className="mon-chart__axis">{nf(max * f)}</text>
          </g>
        ))}
        {points.map((p, i) => {
          const x = P + i * bw;
          return (
            <g key={p[0]} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={0} width={bw} height={H} fill="transparent" />
              <rect x={x + bw * 0.15} y={y(p[1])} width={bw * 0.7} height={Math.max(0, H - 18 - y(p[1]))} rx={Math.min(3, bw * 0.3)}
                    className={`mon-chart__bar${hover === i ? ' is-hover' : ''}`} />
              {p[3] > 0 && <rect x={x + bw * 0.15} y={y(p[3])} width={bw * 0.7} height={Math.max(2, H - 18 - y(p[3]))} rx={Math.min(3, bw * 0.3)} className="mon-chart__err" />}
            </g>
          );
        })}
        <path d={avgLine} className="mon-chart__avg" />
        <text x={P} y={H - 2} className="mon-chart__axis">{clock(points[0]?.[0] ?? Date.now()).slice(0, 5)}</text>
        <text x={W} y={H - 2} textAnchor="end" className="mon-chart__axis">{t('mon.now', 'now')}</text>
      </svg>
      <div className="mon-chart__legend">
        {h ? (
          <span><strong>{hourly ? stamp(h[0]) : clock(h[0]).slice(0, 5)}</strong> · {nf(h[1])} {t('mon.requests', 'requests')} · {nf(h[2])} 4xx · {nf(h[3])} 5xx · {nf(h[4])} ms</span>
        ) : (
          <>
            <span><i className="mon-dot mon-dot--bar" /> {t('mon.requests', 'requests')}</span>
            <span><i className="mon-dot mon-dot--err" /> {t('mon.serverErrors', 'server errors')}</span>
            <span><i className="mon-dot mon-dot--avg" /> {t('mon.avgTime', 'average time')}</span>
          </>
        )}
      </div>
    </div>
  );
};

/* ── logs ─────────────────────────────────────────────────────────────────────────────────── */
const LEVELS = ['ALL', 'ERROR', 'WARN', 'INFO'] as const;

const LogViewer: React.FC<{ live: boolean; tick: number }> = ({ live, tick }) => {
  const { t } = useTranslation();
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('ALL');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<LogEntry[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [more, setMore] = useState(true);

  const load = useCallback(async (before?: number) => {
    try {
      const r = await monitoringService.logs({ level, q: query || undefined, limit: 150, before });
      setErr('');
      setMore(r.entries.length === 150);
      setRows((old) => (before ? [...old, ...r.entries] : r.entries));
    } catch (e) {
      setErr(extractApiError(e));
    }
  }, [level, query]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (live && tick > 0) load(); }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const id = window.setTimeout(() => setQuery(q.trim()), 350);
    return () => window.clearTimeout(id);
  }, [q]);

  return (
    <Panel icon="isax-document-text" title={t('mon.logs', 'Logs')} className="mon-panel--wide"
           extra={<span className="mon-muted">{t('mon.logsNote', 'Newest first · kept in memory since the last restart')}</span>}>
      <div className="mon-logbar">
        <div className="mon-seg" role="tablist">
          {LEVELS.map((l) => (
            <button key={l} type="button" role="tab" aria-selected={level === l} className={level === l ? 'is-on' : ''} onClick={() => setLevel(l)}>
              {l === 'ALL' ? t('mon.all', 'All') : l}
            </button>
          ))}
        </div>
        <label className="mon-search">
          <i className="isax isax-search-normal-1" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('mon.searchLogs', 'Search the logs')} />
        </label>
      </div>
      {err && <p className="cha__err">{err}</p>}
      <div className="mon-logs">
        {rows.length === 0 && <p className="mon-empty">{t('mon.noLogs', 'Nothing here yet')}</p>}
        {rows.map((r) => (
          <div key={r.seq} className={`mon-log mon-log--${r.level.toLowerCase()}`}>
            <button type="button" className="mon-log__line" onClick={() => setOpen(open === r.seq ? null : r.seq)} aria-expanded={open === r.seq}>
              <time>{clock(r.at)}</time>
              <span className="mon-log__lv">{r.level}</span>
              <span className="mon-log__src">{r.logger}</span>
              <span className="mon-log__msg">{r.message}</span>
              {r.error && <i className="isax isax-danger mon-log__has" />}
            </button>
            {open === r.seq && (
              <pre className="mon-log__detail">{`${stamp(r.at)} · ${r.thread}\n${r.message}${r.error ? `\n\n${r.error}` : ''}`}</pre>
            )}
          </div>
        ))}
      </div>
      {more && rows.length > 0 && (
        <button type="button" className="mon-btn mon-btn--ghost mon-more" onClick={() => load(rows[rows.length - 1].seq)}>
          {t('mon.older', 'Show older')}
        </button>
      )}
    </Panel>
  );
};

/* ── page ─────────────────────────────────────────────────────────────────────────────────── */
const BUSINESS: { key: string; label: string; icon: string; money?: boolean; bad?: boolean }[] = [
  { key: 'members', label: 'Members', icon: 'isax-people' },
  { key: 'newMembersToday', label: 'New today', icon: 'isax-people' },
  { key: 'newMembers7d', label: 'New this week', icon: 'isax-people' },
  { key: 'signedIn24h', label: 'Signed in (24 h)', icon: 'isax-lock' },
  { key: 'premiumActive', label: 'Premium members', icon: 'isax-crown' },
  { key: 'paymentsToday', label: 'Payments today', icon: 'isax-card' },
  { key: 'revenueToday', label: 'Revenue today', icon: 'isax-wallet-money', money: true },
  { key: 'revenue30d', label: 'Revenue (30 days)', icon: 'isax-wallet-money', money: true },
  { key: 'failedPayments24h', label: 'Failed payments (24 h)', icon: 'isax-card', bad: true },
  { key: 'pendingPayments24h', label: 'Unfinished payments (24 h)', icon: 'isax-timer-1' },
  { key: 'openTickets', label: 'Open tickets', icon: 'isax-ticket', bad: true },
  { key: 'screenshotAttempts24h', label: 'Screenshot attempts (24 h)', icon: 'isax-camera', bad: true },
  { key: 'boutiqueNewOrders', label: 'Boutique: orders to handle', icon: 'isax-shopping-cart' },
  { key: 'boutiqueOrdersToday', label: 'Boutique: orders today', icon: 'isax-shopping-cart' },
];

const AdminMonitoring: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAppSelector((s) => s.auth);
  const alertTitle = useAlertTitle();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [err, setErr] = useState('');
  const [live, setLive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [hourly, setHourly] = useState(false);
  const [note, setNote] = useState('');
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      setSnap(await monitoringService.snapshot());
      setErr('');
    } catch (e) {
      setErr(extractApiError(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => { if (user?.superAdmin) refresh(); }, [user?.superAdmin, refresh]);
  useEffect(() => {
    if (!live || !user?.superAdmin) return undefined;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      refresh();
      setTick((n) => n + 1);
    }, 30_000);
    return () => window.clearInterval(id);
  }, [live, user?.superAdmin, refresh]);

  const testAlert = async () => {
    setNote('');
    try {
      const r = await monitoringService.testAlert();
      setNote(t('mon.testSent', 'Test email sent to {{n}} super admin(s).', { n: r.sentTo }));
    } catch (e) {
      setNote(extractApiError(e));
    }
  };

  const server = snap && !isFailed(snap.server) ? (snap.server as ServerInfo) : null;
  const jvm = snap && !isFailed(snap.jvm) ? (snap.jvm as JvmInfo) : null;
  const db = snap && !isFailed(snap.database) ? (snap.database as DbInfo) : null;
  const services = snap && Array.isArray(snap.services) ? (snap.services as Service[]) : null;
  const backups = snap && !isFailed(snap.backups) ? (snap.backups as Backups) : null;
  const traffic = snap && !isFailed(snap.traffic) ? (snap.traffic as Traffic) : null;
  const logs = snap && !isFailed(snap.logs) ? (snap.logs as LogSummary) : null;
  const biz = snap && !isFailed(snap.business) ? (snap.business as Business) : null;

  const memPct = pct(server?.hostMemoryUsed, server?.hostMemoryTotal);
  const mainDisk = server?.disks?.[0];
  const servicesDown = services?.filter((s) => !s.ok && s.kind !== 'config').length ?? 0;
  const points = useMemo(() => (traffic ? (hourly ? traffic.series24h : traffic.series) : []), [traffic, hourly]);

  if (user && !user.superAdmin) {
    return (
      <LuxuryDashboardLayout>
        <div className="cha">
          <div className="mon-locked">
            <i className="isax isax-lock" />
            <h1>{t('mon.lockedTitle', 'Super admins only')}</h1>
            <p>{t('mon.lockedText', 'Platform monitoring is open to the super admin accounts set on the server.')}</p>
          </div>
        </div>
      </LuxuryDashboardLayout>
    );
  }

  const alerts = snap?.alerts ?? [];
  const critical = alerts.some((a) => a.level === 'critical');

  return (
    <LuxuryDashboardLayout>
      <div className="cha mon">
        <div className="cha__head">
          <div>
            <h1>{t('mon.title', 'Platform monitoring')}</h1>
            <p>{t('mon.sub', 'The server, the database, the services and the traffic of saralowe.ma, live.')}</p>
          </div>
          <div className="mon-actions">
            <span className="mon-updated">
              <i className={`mon-live${live ? ' is-on' : ''}`} />
              {snap ? t('mon.updated', 'Updated {{time}}', { time: clock(snap.at) }) : t('common.loading', 'Loading…')}
            </span>
            <button type="button" className="mon-btn mon-btn--ghost" onClick={() => setLive((v) => !v)} aria-pressed={live}>
              {live ? t('mon.pause', 'Pause') : t('mon.resume', 'Auto refresh')}
            </button>
            <button type="button" className="mon-btn" onClick={() => { refresh(); setTick((n) => n + 1); }} disabled={busy}>
              <i className={`isax isax-refresh${busy ? ' mon-spin' : ''}`} /> {t('mon.refresh', 'Refresh')}
            </button>
          </div>
        </div>
        {err && <p className="cha__err" role="alert">{err}</p>}

        {/* status banner */}
        {snap && (
          <section className={`mon-status ${alerts.length === 0 ? 'is-ok' : critical ? 'is-bad' : 'is-warn'}`}>
            <span className="mon-status__icon"><i className={`isax ${alerts.length === 0 ? 'isax-shield-tick' : 'isax-warning-2'}`} /></span>
            <div className="mon-status__body">
              <h2>
                {alerts.length === 0
                  ? t('mon.allGood', 'Everything is running normally')
                  : t('mon.someIssues', '{{n}} thing(s) need a look', { n: alerts.length })}
              </h2>
              {alerts.length === 0 ? (
                <p>{t('mon.allGoodText', 'Checked every 5 minutes. If something goes wrong, the super admins get an email.')}</p>
              ) : (
                <ul>
                  {alerts.map((a) => (
                    <li key={a.key + a.title} className={`is-${a.level}`}><strong>{alertTitle(a.title)}</strong> · <bdi>{a.detail}</bdi></li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}

        {/* key numbers */}
        <div className="mon-tiles">
          <div className={`mon-tile ${tone(server?.cpuPercent)}`}>
            <span>{t('mon.cpu', 'Processor')}</span>
            <strong>{server?.cpuPercent == null ? '—' : `${server.cpuPercent}%`}</strong>
            <small>{server ? t('mon.loadOf', 'Load {{l}} · {{c}} cores', { l: server.load?.[0]?.toFixed(2), c: server.cpus }) : '—'}</small>
          </div>
          <div className={`mon-tile ${tone(memPct, 80, 92)}`}>
            <span>{t('mon.memory', 'Memory')}</span>
            <strong>{memPct == null ? '—' : `${memPct}%`}</strong>
            <small>{server ? `${bytes(server.hostMemoryUsed)} / ${bytes(server.hostMemoryTotal)}` : '—'}</small>
          </div>
          <div className={`mon-tile ${tone(mainDisk?.usedPercent, 80, 90)}`}>
            <span>{t('mon.disk', 'Disk')}</span>
            <strong>{mainDisk ? `${mainDisk.usedPercent}%` : '—'}</strong>
            <small>{mainDisk ? t('mon.free', '{{v}} free', { v: bytes(mainDisk.free) }) : '—'}</small>
          </div>
          <div className="mon-tile">
            <span>{t('mon.req5m', 'Requests (5 min)')}</span>
            <strong>{nf(traffic?.last5m.requests)}</strong>
            <small>{traffic ? t('mon.avgMs', 'avg {{ms}} ms', { ms: traffic.last5m.avgMs }) : '—'}</small>
          </div>
          <div className={`mon-tile ${traffic && traffic.last1h.serverErrors > 0 ? 'is-warn' : 'is-ok'}`}>
            <span>{t('mon.err1h', 'Server errors (1 h)')}</span>
            <strong>{nf(traffic?.last1h.serverErrors)}</strong>
            <small>{logs ? t('mon.errLogs', '{{n}} error logs', { n: logs.error1h }) : '—'}</small>
          </div>
          <div className={`mon-tile ${db ? (db.pingMs > 500 ? 'is-bad' : db.pingMs > 100 ? 'is-warn' : 'is-ok') : snap ? 'is-bad' : ''}`}>
            <span>{t('mon.database', 'Database')}</span>
            <strong>{db ? `${db.pingMs} ms` : snap ? t('mon.down', 'Down') : '—'}</strong>
            <small>{db ? bytes(db.sizeBytes) : '—'}</small>
          </div>
          <div className={`mon-tile ${servicesDown ? 'is-bad' : services ? 'is-ok' : ''}`}>
            <span>{t('mon.services', 'Services')}</span>
            <strong>{services ? `${services.filter((s) => s.ok || s.kind === 'config').length}/${services.length}` : '—'}</strong>
            <small>{servicesDown ? t('mon.nDown', '{{n}} down', { n: servicesDown }) : t('mon.allUp', 'all up')}</small>
          </div>
          <div className="mon-tile">
            <span>{t('mon.uptime', 'Running for')}</span>
            <strong>{dur(jvm?.uptimeSeconds)}</strong>
            <small>{server?.hostUptimeSeconds != null ? t('mon.serverUp', 'server up {{d}}', { d: dur(server.hostUptimeSeconds) }) : '—'}</small>
          </div>
        </div>

        <div className="mon-grid">
          {/* traffic */}
          <Panel icon="isax-chart-2" title={t('mon.traffic', 'Traffic')} className="mon-panel--wide"
                 extra={(
                   <div className="mon-seg">
                     <button type="button" className={!hourly ? 'is-on' : ''} onClick={() => setHourly(false)}>{t('mon.lastHour', 'Last hour')}</button>
                     <button type="button" className={hourly ? 'is-on' : ''} onClick={() => setHourly(true)}>{t('mon.last24', '24 hours')}</button>
                   </div>
                 )}>
            {snap && !traffic ? <Broken what={snap.traffic} /> : (
              <>
                <div className="mon-mini">
                  {traffic && ([['last5m', t('mon.w5', '5 min')], ['last1h', t('mon.w60', '1 hour')], ['last24h', t('mon.w24', '24 hours')]] as const).map(([k, label]) => {
                    const w = traffic[k];
                    return (
                      <div key={k}>
                        <span>{label}</span>
                        <strong>{nf(w.requests)}</strong>
                        <small>{nf(w.clientErrors)} 4xx · {nf(w.serverErrors)} 5xx · {t('mon.avgMs', 'avg {{ms}} ms', { ms: w.avgMs })} · max {nf(w.maxMs)} ms</small>
                      </div>
                    );
                  })}
                </div>
                {points.length > 0 && <TrafficChart points={points} hourly={hourly} />}
                <p className="mon-muted">{t('mon.trafficNote', 'API requests counted since the last restart ({{n}} in all). Pages and pictures served by the web server are not counted.', { n: nf(traffic?.sinceStart) })}</p>
              </>
            )}
          </Panel>

          {/* server */}
          <Panel icon="isax-monitor" title={t('mon.server', 'Server')}>
            {snap && !server ? <Broken what={snap.server} /> : server && (
              <>
                <Bar label={t('mon.cpu', 'Processor')} value={server.cpuPercent ?? null} note={t('mon.loadAvg', 'Load 1 / 5 / 15 min: {{a}}', { a: server.load.map((l) => l.toFixed(2)).join(' / ') })} />
                <Bar label={t('mon.memory', 'Memory')} value={memPct} warn={80} bad={92} note={`${bytes(server.hostMemoryUsed)} / ${bytes(server.hostMemoryTotal)}`} />
                {!!server.hostSwapTotal && <Bar label={t('mon.swap', 'Swap')} value={pct(server.hostSwapUsed, server.hostSwapTotal)} note={`${bytes(server.hostSwapUsed)} / ${bytes(server.hostSwapTotal)}`} />}
                {server.disks.map((d) => (
                  <Bar key={d.label} label={d.label} value={d.usedPercent} warn={80} bad={90} note={t('mon.diskNote', '{{free}} free of {{total}}', { free: bytes(d.free), total: bytes(d.total) })} />
                ))}
                <Row k={t('mon.uploads', 'Uploaded files')} v={bytes(server.uploadsBytes)} />
                <Row k={t('mon.system', 'System')} v={server.os} />
              </>
            )}
          </Panel>

          {/* services */}
          <Panel icon="isax-global" title={t('mon.services', 'Services')}>
            {snap && !services ? <Broken what={snap.services} /> : services?.map((s) => (
              <div key={s.name} className="mon-svc">
                <i className={`mon-svc__dot ${s.ok ? 'is-ok' : s.kind === 'config' ? 'is-off' : 'is-bad'}`} />
                <span className="mon-svc__name">{s.name}</span>
                <span className="mon-svc__detail">{s.detail}{s.ms != null ? ` · ${s.ms} ms` : ''}</span>
              </div>
            ))}
          </Panel>

          {/* database */}
          <Panel icon="isax-element-3" title={t('mon.database', 'Database')}>
            {snap && !db ? <Broken what={snap.database} /> : db && (
              <>
                <Row k={t('mon.answer', 'Answers in')} v={`${db.pingMs} ms`} />
                <Row k={t('mon.size', 'Size')} v={bytes(db.sizeBytes)} />
                <Row k={t('mon.connections', 'Connections')} v={`${db.connections.reduce((a, c) => a + Number(c.n), 0)} / ${db.maxConnections} · ${db.connections.map((c) => `${c.n} ${c.state}`).join(', ')}`} />
                {db.pool && <Row k={t('mon.pool', 'App pool')} v={t('mon.poolV', '{{a}} busy · {{i}} idle · {{w}} waiting · max {{m}}', { a: db.pool.active, i: db.pool.idle, w: db.pool.waiting, m: db.pool.max })} />}
                <Row k={t('mon.longest', 'Longest running query')} v={`${db.longestQuerySeconds} s`} />
                <Row k={t('mon.migration', 'Last migration')} v={`V${db.migration}`} />
                <Row k={t('mon.version', 'Version')} v={db.version} />
                <h3 className="mon-sub">{t('mon.biggest', 'Biggest tables')}</h3>
                <div className="mon-table">
                  {db.tables.map((tb) => (
                    <div key={tb.name}><span>{tb.name}</span><span>{nf(tb.rows)} {t('mon.rows', 'rows')}</span><strong>{bytes(tb.bytes)}</strong></div>
                  ))}
                </div>
              </>
            )}
          </Panel>

          <div className="mon-stack">
            {/* java */}
            <Panel icon="isax-setting-2" title={t('mon.app', 'Application')}>
              {snap && !jvm ? <Broken what={snap.jvm} /> : jvm && (
                <>
                  <Bar label={t('mon.heap', 'Java memory')} value={pct(jvm.heapUsed, jvm.heapMax)} warn={80} bad={92} note={`${bytes(jvm.heapUsed)} / ${bytes(jvm.heapMax)}`} />
                  <Row k={t('mon.started', 'Started')} v={stamp(jvm.startedAt)} />
                  <Row k={t('mon.threads', 'Threads')} v={t('mon.threadsV', '{{n}} (peak {{p}})', { n: jvm.threads, p: jvm.threadsPeak })} />
                  <Row k={t('mon.gc', 'Memory clean-ups')} v={t('mon.gcV', '{{n}} · {{ms}} ms in all', { n: nf(jvm.gcCount), ms: nf(jvm.gcMillis) })} />
                  <Row k={t('mon.processCpu', 'App processor use')} v={server?.processCpuPercent != null ? `${server.processCpuPercent}%` : '—'} />
                  <Row k={t('mon.java', 'Java')} v={jvm.java} />
                  <Row k={t('mon.profile', 'Profile')} v={jvm.profile || '—'} />
                  <Row k={t('mon.superAdmins', 'Super admins')} v={snap?.superAdmins ?? '—'} />
                </>
              )}
            </Panel>

            {/* backups */}
            <Panel icon="isax-folder-2" title={t('mon.backups', 'Backups')}>
              {snap && !backups ? <Broken what={snap.backups} /> : backups && (!backups.mounted ? (
                <p className="mon-muted">{t('mon.backupsOff', 'The backups folder is not connected to the app yet. It is connected on the next deploy.')}</p>
              ) : (
                <>
                  <Row k={t('mon.latestBackup', 'Latest backup')} v={backups.latestAgeHours == null ? '—' : t('mon.hoursAgo', '{{h}} h ago', { h: backups.latestAgeHours })} />
                  <Row k={t('mon.backupCount', 'Backups on the server')} v={`${nf(backups.count)} · ${bytes(backups.totalBytes)}`} />
                  <Row k={t('mon.offsite', 'Copy outside the server')} v={<span className="mon-warn-text">{t('mon.offsiteNo', 'Not set up yet')}</span>} />
                  <div className="mon-table">
                    {backups.latest?.map((b) => (
                      <div key={b.name}><span title={b.name}>{b.name}</span><span>{stamp(b.at)}</span><strong>{bytes(b.bytes)}</strong></div>
                    ))}
                  </div>
                </>
              ))}
            </Panel>
          </div>

          {/* business */}
          <Panel icon="isax-chart-21" title={t('mon.business', 'Today on the platform')} className="mon-panel--wide">
            {snap && !biz ? <Broken what={snap.business} /> : (
              <div className="mon-biz">
                {BUSINESS.map((b) => {
                  const v = biz?.[b.key];
                  return (
                    <div key={b.key} className={b.bad && v ? 'is-attn' : ''}>
                      <i className={`isax ${b.icon}`} />
                      <span>{t(`mon.biz.${b.key}`, b.label)}</span>
                      <strong>{b.money ? `${nf(v)} DH` : nf(v)}</strong>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          {/* endpoints */}
          <Panel icon="isax-messages" title={t('mon.endpoints', 'Busiest pages of the API')}>
            <div className="mon-table mon-table--ep">
              {traffic?.topEndpoints.map((e) => (
                <div key={e.endpoint}><span title={e.endpoint}>{e.endpoint}</span><span>{nf(e.avgMs)} ms</span><strong>{nf(e.count)}</strong></div>
              ))}
              {traffic && traffic.topEndpoints.length === 0 && <p className="mon-empty">{t('mon.noTraffic', 'No requests yet')}</p>}
            </div>
          </Panel>
          <Panel icon="isax-timer-1" title={t('mon.slowest', 'Slowest')}>
            <div className="mon-table mon-table--ep">
              {traffic?.slowEndpoints.map((e) => (
                <div key={e.endpoint}><span title={e.endpoint}>{e.endpoint}</span><span>max {nf(e.maxMs)} ms</span><strong className={tone(e.avgMs, 500, 1500)}>{nf(e.avgMs)} ms</strong></div>
              ))}
              {traffic && traffic.slowEndpoints.length === 0 && <p className="mon-empty">{t('mon.noTraffic', 'No requests yet')}</p>}
            </div>
          </Panel>

          {/* recent server errors + alert history */}
          <Panel icon="isax-danger" title={t('mon.recentErrors', 'Recent server errors')}>
            <div className="mon-table mon-table--ep">
              {traffic?.lastServerErrors.map((e, i) => (
                <div key={i}><span title={e.path}>{e.method} {e.path}</span><span>{stamp(e.at)}</span><strong className="is-bad">{e.status}</strong></div>
              ))}
              {traffic && traffic.lastServerErrors.length === 0 && <p className="mon-empty">{t('mon.noErrors', 'No server errors since the last restart')}</p>}
            </div>
          </Panel>
          <Panel icon="isax-notification-bing" title={t('mon.alertEmails', 'Alert emails')}
                 extra={<button type="button" className="mon-btn mon-btn--ghost" onClick={testAlert}><i className="isax isax-sms" /> {t('mon.sendTest', 'Send a test')}</button>}>
            {note && <p className="mon-note">{note}</p>}
            <div className="mon-table">
              {snap?.alertHistory.map((h, i) => (
                <div key={i}><span title={h.detail}>{alertTitle(h.title)}</span><span>{stamp(h.at)}</span><strong className={h.level === 'critical' ? 'is-bad' : 'is-warn'}>{h.level === 'critical' ? t('mon.critical', 'critical') : t('mon.warning', 'warning')}</strong></div>
              ))}
              {snap && snap.alertHistory.length === 0 && <p className="mon-empty">{t('mon.noAlerts', 'No alert sent since the last restart')}</p>}
            </div>
          </Panel>

          <LogViewer live={live} tick={tick} />
        </div>
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminMonitoring;
