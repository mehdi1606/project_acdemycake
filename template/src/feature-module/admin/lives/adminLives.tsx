/**
 * Admin: schedule premium lives, choose the host, set the seat limit (capped at what
 * the server can carry), follow registrations, and cancel or close a live.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import LxEmptyState from '../../../components/LxEmptyState';
import { extractApiError } from '../../../services/api/error.utils';
import {
  AdminLive, AdminRegistrant, HostOption, LIVE_HARD_CAP, LiveAudience, LiveConfig, LiveRequest, LiveStatus, liveService,
} from '../../../services/api/live.service';
import { all_routes } from '../../router/all_routes';
import { fmtWhen, StatusPill, useIsArabic } from '../../lives/LiveParts';
import '../../lives/lives.css';

interface FormState {
  title: string;
  titleAr: string;
  description: string;
  descriptionAr: string;
  coverUrl: string;
  hostId: string;
  start: string;
  minutes: number;
  capacity: number;
  audience: LiveAudience;
}

/** Big photos are shrunk in the browser (max 1920 px wide, JPEG) before they are sent. */
const shrinkImage = (file: File): Promise<File> => new Promise((resolve) => {
  if (file.size <= 1.5 * 1024 * 1024 || !/^image\/(jpe?g|png|webp)$/i.test(file.type)) { resolve(file); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1920 / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) { URL.revokeObjectURL(url); resolve(file); return; }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      URL.revokeObjectURL(url);
      resolve(blob && blob.size < file.size ? new File([blob], 'cover.jpg', { type: 'image/jpeg' }) : file);
    }, 'image/jpeg', 0.85);
  };
  img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
  img.src = url;
});

/** "2026-12-20T19:00" in the admin's own time zone, for <input type="datetime-local">. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const empty = (cap: number): FormState => ({
  title: '', titleAr: '', description: '', descriptionAr: '', coverUrl: '', hostId: '', start: '', minutes: 90, capacity: cap,
  audience: 'EVERYONE',
});

const AdminLives: React.FC = () => {
  const { t } = useTranslation();
  const ar = useIsArabic();
  const [rows, setRows] = useState<AdminLive[]>([]);
  const [hosts, setHosts] = useState<HostOption[]>([]);
  const [config, setConfig] = useState<LiveConfig | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [regsFor, setRegsFor] = useState<AdminLive | null>(null);
  const [regs, setRegs] = useState<AdminRegistrant[]>([]);

  const load = useCallback(async () => {
    try {
      const [list, h, c] = await Promise.all([liveService.adminList(), liveService.adminHosts(), liveService.adminConfig()]);
      setRows(list); setHosts(h); setConfig(c); setErr('');
    } catch (e) { setErr(extractApiError(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const openNew = () => {
    setEditing(null);
    setForm(empty(Math.min(config?.defaultCapacity ?? LIVE_HARD_CAP, LIVE_HARD_CAP)));
    setMsg('');
  };
  const openEdit = (l: AdminLive) => {
    setEditing(l.id);
    setForm({
      title: l.title, titleAr: l.titleAr ?? '', description: l.description ?? '', descriptionAr: l.descriptionAr ?? '',
      coverUrl: l.coverUrl ?? '', hostId: l.hostId, start: toLocalInput(l.startAt),
      minutes: Math.round((new Date(l.endAt).getTime() - new Date(l.startAt).getTime()) / 60000), capacity: l.capacity,
      audience: l.audience ?? 'EVERYONE',
    });
    setMsg('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.start) { setErr(t('livesAdmin.needStart', 'Choose the start date and time.')); return; }
    if (!(form.capacity >= 1 && form.capacity <= max)) {
      setErr(t('livesAdmin.capacityRange', { max, defaultValue: 'Seats must be between 1 and {{max}}.' }));
      return;
    }
    const start = new Date(form.start);
    const body: LiveRequest = {
      title: form.title.trim(),
      titleAr: form.titleAr.trim() || undefined,
      description: form.description.trim() || undefined,
      descriptionAr: form.descriptionAr.trim() || undefined,
      coverUrl: form.coverUrl.trim() || undefined,
      hostId: form.hostId,
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + form.minutes * 60000).toISOString(),
      capacity: Number(form.capacity),
      audience: form.audience,
    };
    setBusy(true); setErr('');
    try {
      if (editing) await liveService.adminUpdate(editing, body);
      else await liveService.adminCreate(body);
      setMsg(editing ? t('livesAdmin.saved', 'Saved. Registered members are told if the time changed.')
        : t('livesAdmin.created', 'Live scheduled. For everyone: members with a membership are told in about 5 minutes. Test lives tell nobody.'));
      setForm(null); setEditing(null);
      await load();
    } catch (e2) { setErr(extractApiError(e2)); } finally { setBusy(false); }
  };

  const setStatus = async (l: AdminLive, status: LiveStatus) => {
    const ask: Partial<Record<LiveStatus, string>> = {
      CANCELLED: t('livesAdmin.cancelConfirm', 'Cancel this live? Every registered member is told.'),
      ENDED: t('livesAdmin.endConfirm', 'Close this live now? Nobody can join any more.'),
    };
    if (ask[status] && !window.confirm(ask[status])) return;
    setErr('');
    try {
      const u = await liveService.adminStatus(l.id, status);
      setRows((rs) => rs.map((r) => (r.id === u.id ? u : r)));
    } catch (e) { setErr(extractApiError(e)); }
  };

  const remove = async (l: AdminLive) => {
    if (!window.confirm(t('livesAdmin.deleteConfirm', 'Delete this live and its registrations for good?'))) return;
    setErr('');
    try { await liveService.adminDelete(l.id); setRows((rs) => rs.filter((r) => r.id !== l.id)); }
    catch (e) { setErr(extractApiError(e)); }
  };

  const uploadCover = async (file?: File) => {
    if (!file) return;
    setUploading(true); setErr('');
    try {
      const url = await liveService.adminUploadCover(await shrinkImage(file));
      set('coverUrl', url);
    } catch (e) { setErr(extractApiError(e)); } finally { setUploading(false); }
  };

  const openRegs = async (l: AdminLive) => {
    setRegsFor(l); setRegs([]);
    try { setRegs(await liveService.adminRegistrants(l.id)); } catch (e) { setErr(extractApiError(e)); }
  };

  const max = Math.min(config?.maxCapacity ?? LIVE_HARD_CAP, LIVE_HARD_CAP);

  return (
    <LuxuryDashboardLayout>
      <div className="lv">
        <div className="lv__head">
          <div>
            <h1>{t('livesAdmin.title', 'Lives')}</h1>
            <p>{t('livesAdmin.sub', 'Schedule a live, choose who hosts it and how many members can book. Only members with an active membership can register.')}</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="lv-btn lv-btn--line" onClick={load}>{t('livesAdmin.refresh', 'Refresh')}</button>
            <button type="button" className="lv-btn lv-btn--gold" onClick={openNew}>{t('livesAdmin.new', 'Schedule a live')}</button>
          </div>
        </div>

        {config && !config.streamingConfigured && (
          <p className="lv__note">{t('livesAdmin.notConfigured', 'Streaming is not switched on on the server yet: you can schedule lives and members can book, but nobody can enter the room until it is.')}</p>
        )}
        {err && <p className="lv__err" role="alert">{err}</p>}
        {msg && <p className="lv__note" role="status">{msg}</p>}

        {form && (
          <form className="lv-form" onSubmit={save}>
            <h2>{editing ? t('livesAdmin.editTitle', 'Edit the live') : t('livesAdmin.newTitle', 'New live')}</h2>
            <label>{t('livesAdmin.fTitle', 'Title (English)')}
              <input required maxLength={200} value={form.title} onChange={(e) => set('title', e.target.value)} />
            </label>
            <label>{t('livesAdmin.fTitleAr', 'Title (Arabic)')}
              <input dir="rtl" maxLength={200} value={form.titleAr} onChange={(e) => set('titleAr', e.target.value)} />
            </label>
            <label>{t('livesAdmin.fDesc', 'What you will make (English)')}
              <textarea value={form.description} onChange={(e) => set('description', e.target.value)} />
            </label>
            <label>{t('livesAdmin.fDescAr', 'What you will make (Arabic)')}
              <textarea dir="rtl" value={form.descriptionAr} onChange={(e) => set('descriptionAr', e.target.value)} />
            </label>
            <label>{t('livesAdmin.fHost', 'Host')}
              <select required value={form.hostId} onChange={(e) => set('hostId', e.target.value)}>
                <option value="">{t('livesAdmin.chooseHost', 'Choose the host…')}</option>
                {hosts.map((h) => (
                  <option key={h.id} value={h.id}>{h.name} · {h.role === 'ADMIN' ? t('livesAdmin.roleAdmin', 'admin') : t('livesAdmin.roleInstructor', 'instructor')}</option>
                ))}
              </select>
            </label>
            <label>{t('livesAdmin.fStart', 'Start (your time zone)')}
              <input type="datetime-local" required value={form.start} onChange={(e) => set('start', e.target.value)} />
            </label>
            <label>{t('livesAdmin.fLength', 'Length')}
              <select value={form.minutes} onChange={(e) => set('minutes', Number(e.target.value))}>
                {[30, 45, 60, 90, 120, 150, 180, 240].map((m) => (
                  <option key={m} value={m}>{t('livesAdmin.minutes', { count: m, defaultValue: '{{count}} minutes' })}</option>
                ))}
              </select>
            </label>
            <label>{t('livesAdmin.fCapacity', 'Seats')} <small>{t('livesAdmin.capacityHelp', { max, defaultValue: 'At most {{max}}: what the server carries smoothly.' })}</small>
              <input type="number" min={1} max={max} required value={form.capacity} onChange={(e) => set('capacity', Number(e.target.value))} />
            </label>
            <fieldset className="is-wide lv-audience">
              <legend>{t('livesAdmin.fAudience', 'Who is this live for?')}</legend>
              <label className={form.audience === 'EVERYONE' ? 'is-on' : ''}>
                <input type="radio" name="audience" value="EVERYONE" checked={form.audience === 'EVERYONE'} onChange={() => set('audience', 'EVERYONE')} />
                <span><b>{t('livesAdmin.audEveryone', 'Everyone')}</b><small>{t('livesAdmin.audEveryoneHelp', 'Members with an active membership. They are told when it is announced and when it starts.')}</small></span>
              </label>
              <label className={form.audience === 'STAFF' ? 'is-on' : ''}>
                <input type="radio" name="audience" value="STAFF" checked={form.audience === 'STAFF'} onChange={() => set('audience', 'STAFF')} />
                <span><b>{t('livesAdmin.audStaff', 'Test (staff only)')}</b><small>{t('livesAdmin.audStaffHelp', 'Only instructors and admins see, book and join it. Students never see it and get no notification.')}</small></span>
              </label>
            </fieldset>
            <div className="is-wide lv-cover">
              <span className="lv-cover__label">{t('livesAdmin.fCover', 'Cover picture (optional)')} <small>{t('livesAdmin.coverHelp', 'JPG, PNG or WebP. Wide pictures (16:9) look best.')}</small></span>
              <div className="lv-cover__row">
                <div className="lv-cover__preview">
                  {form.coverUrl ? <img src={form.coverUrl} alt="" /> : <span>SARALÖWE · LIVE</span>}
                </div>
                <div className="lv-cover__actions">
                  <label className="lv-btn lv-btn--line">
                    <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={uploading}
                           onChange={(e) => { uploadCover(e.target.files?.[0]); e.target.value = ''; }} />
                    {uploading ? t('livesAdmin.uploading', 'Uploading…') : form.coverUrl ? t('livesAdmin.changeCover', 'Change the picture') : t('livesAdmin.uploadCover', 'Upload a picture')}
                  </label>
                  {form.coverUrl && !uploading && (
                    <button type="button" className="lv-btn lv-btn--line" onClick={() => set('coverUrl', '')}>{t('livesAdmin.removeCover', 'Remove')}</button>
                  )}
                </div>
              </div>
            </div>
            <div className="lv-form__actions">
              <button type="button" className="lv-btn lv-btn--line" onClick={() => { setForm(null); setEditing(null); }}>{t('livesAdmin.close', 'Close')}</button>
              <button type="submit" className="lv-btn lv-btn--gold" disabled={busy || uploading}>{editing ? t('livesAdmin.save', 'Save') : t('livesAdmin.schedule', 'Schedule')}</button>
            </div>
          </form>
        )}

        {rows.length === 0 ? (
          <div className="lx-card"><LxEmptyState icon="isax-video" title={t('livesAdmin.none', 'No live yet.')} text="" /></div>
        ) : (
          <div className="lv-table-wrap">
            <table className="lv-table">
              <thead>
                <tr>
                  <th>{t('livesAdmin.colLive', 'Live')}</th>
                  <th>{t('livesAdmin.colWhen', 'When')}</th>
                  <th>{t('livesAdmin.colSeats', 'Seats')}</th>
                  <th>{t('livesAdmin.colStatus', 'Status')}</th>
                  <th>{t('livesAdmin.colActions', 'Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => {
                  const closed = l.status === 'ENDED' || l.status === 'CANCELLED';
                  return (
                    <tr key={l.id}>
                      <td><b>{(ar && l.titleAr) || l.title}</b>{l.audience === 'STAFF' && <> <span className="lv-pill lv-pill--test">{t('lives.testBadge', 'Test · staff only')}</span></>}<div style={{ fontSize: 12.5 }}>{t('lives.withHost', { name: l.hostName, defaultValue: 'With {{name}}' })}</div></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtWhen(l.startAt, ar)}</td>
                      <td>
                        <b>{l.registered}</b> / {l.capacity}
                        <div style={{ fontSize: 12 }}>{t('livesAdmin.joined', { count: l.joined, defaultValue: '{{count}} came in' })}</div>
                      </td>
                      <td>
                        <StatusPill status={l.status} />
                        {l.announcedAt && <div style={{ fontSize: 11.5, marginTop: 4 }}>{t('livesAdmin.announced', 'Announced')}</div>}
                      </td>
                      <td>
                        <div className="lv-table__actions">
                          <button type="button" className="lv-btn lv-btn--line" onClick={() => openRegs(l)}>{t('livesAdmin.registrants', 'Registered')}</button>
                          {!closed && <button type="button" className="lv-btn lv-btn--line" onClick={() => openEdit(l)}>{t('livesAdmin.edit', 'Edit')}</button>}
                          {!closed && <Link className="lv-btn lv-btn--gold" to={all_routes.liveRoom.replace(':id', l.id)}>{t('livesAdmin.openRoom', 'Open the room')}</Link>}
                          {l.status === 'LIVE' && <button type="button" className="lv-btn lv-btn--line" onClick={() => setStatus(l, 'ENDED')}>{t('livesAdmin.endNow', 'End now')}</button>}
                          {!closed && <button type="button" className="lv-btn lv-btn--dark" onClick={() => setStatus(l, 'CANCELLED')}>{t('livesAdmin.cancel', 'Cancel')}</button>}
                          {(closed || l.registered === 0) && <button type="button" className="lv-btn lv-btn--line" onClick={() => remove(l)}>{t('livesAdmin.delete', 'Delete')}</button>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {regsFor && (
          <div className="lv-drawer" role="dialog" aria-modal="true" onClick={() => setRegsFor(null)}>
            <div className="lv-drawer__box" onClick={(e) => e.stopPropagation()}>
              <div className="lv-drawer__head">
                <h2>{(ar && regsFor.titleAr) || regsFor.title} · {regs.length} / {regsFor.capacity}</h2>
                <button type="button" onClick={() => setRegsFor(null)} aria-label={t('livesAdmin.close', 'Close')}>✕</button>
              </div>
              {regs.length === 0 ? (
                <LxEmptyState icon="isax-people" title={t('livesAdmin.noRegs', 'Nobody has registered yet.')} text="" />
              ) : (
                <div className="lv-table-wrap">
                  <table className="lv-table">
                    <thead>
                      <tr>
                        <th>{t('livesAdmin.colMember', 'Member')}</th>
                        <th>{t('livesAdmin.colContact', 'Contact')}</th>
                        <th>{t('livesAdmin.colRegistered', 'Registered on')}</th>
                        <th>{t('livesAdmin.colCame', 'Came in')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {regs.map((r) => (
                        <tr key={r.userId}>
                          <td><b>{r.userName}</b>{!r.premiumNow && <div style={{ fontSize: 12 }}>{t('livesAdmin.membershipEnded', 'Membership ended')}</div>}</td>
                          <td style={{ fontSize: 12.5 }}>
                            <a href={`mailto:${r.userEmail}`}>{r.userEmail}</a>
                            {r.userPhone && <div>{r.userPhone}</div>}
                          </td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{new Date(r.registeredAt).toLocaleString(ar ? 'ar-MA' : undefined)}</td>
                          <td style={{ fontSize: 12.5 }}>{r.firstJoinedAt ? new Date(r.firstJoinedAt).toLocaleTimeString(ar ? 'ar-MA' : undefined, { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default AdminLives;
