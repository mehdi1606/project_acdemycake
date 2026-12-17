import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { App } from 'antd';
import LuxuryDashboardLayout from '../../../components/LuxuryDashboardLayout';
import {
  courseTranslationService, CourseTranslations as Data, TrChange, TrItem, TrLang,
} from '../../../services/api/courseTranslation.service';
import './courseTranslations.css';

/**
 * Correction screen. The course is typed once (in English); the platform's own
 * translator makes the French and Arabic. Here the owner or an admin reads each
 * translation, fixes it, or marks it as checked. The whole course can also be
 * downloaded as a file, polished outside the platform, and imported back.
 */

const LANG_NAME: Record<TrLang, string> = { en: 'English', fr: 'Français', ar: 'العربية' };
const FILE_KIND = 'saralowe-course-translations';

type Drafts = Record<string, string>; // `${key}|${lang}` → text

const draftKey = (key: string, lang: TrLang) => `${key}|${lang}`;

const CourseTranslations: React.FC = () => {
  const { courseId = '' } = useParams<{ courseId: string }>();
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Drafts>({});
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'todo'>('all');
  const fileRef = useRef<HTMLInputElement>(null);

  const tRef = useRef(t);
  tRef.current = t;
  const load = useCallback(() => {
    setError('');
    return courseTranslationService.get(courseId)
      .then((d) => { setData(d); setDrafts({}); })
      .catch((e) => setError(e?.response?.data?.message || tRef.current('courseTr.loadError', 'Could not load the translations.')));
  }, [courseId]);

  useEffect(() => { load(); }, [load]);

  // Translations still being made by the machine: look again in a few seconds.
  const pending = useMemo(
    () => (data?.items ?? []).some((it) => Object.values(it.versions).some((v) => v && v.text == null)),
    [data],
  );
  useEffect(() => {
    if (!pending || Object.keys(drafts).length) return;
    const id = window.setTimeout(load, 8000);
    return () => window.clearTimeout(id);
  }, [pending, drafts, load]);

  const changes: TrChange[] = useMemo(() => {
    if (!data) return [];
    const out: TrChange[] = [];
    for (const it of data.items) {
      for (const [lang, v] of Object.entries(it.versions) as [TrLang, { text: string | null; reviewed: boolean }][]) {
        const k = draftKey(it.key, lang);
        if (!(k in drafts)) continue;
        const now = drafts[k];
        if (now.trim() !== (v.text ?? '').trim() || !v.reviewed) out.push({ key: it.key, lang, text: now });
      }
    }
    return out;
  }, [data, drafts]);

  const save = (list: TrChange[]) => {
    if (!list.length) return Promise.resolve();
    setSaving(true);
    return courseTranslationService.save(courseId, list)
      .then((r) => {
        message.success(t('courseTr.saved', '{{count}} translations saved', { count: r?.saved ?? list.length }));
        return load();
      })
      .catch((e) => { message.error(e?.response?.data?.message || t('courseTr.saveError', 'Could not save. Please try again.')); })
      .finally(() => setSaving(false));
  };

  const download = () => {
    if (!data) return;
    const file = { kind: FILE_KIND, ...data };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const slug = (data.courseTitle || 'course').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
    a.download = `translations-${slug || 'course'}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  const importFile = (f: File) => {
    if (!data) return;
    f.text().then((raw) => {
      let file: { kind?: string; courseId?: string; items?: TrItem[] };
      try { file = JSON.parse(raw); } catch { throw new Error('json'); }
      if (file.kind !== FILE_KIND || !Array.isArray(file.items)) throw new Error('kind');
      if (file.courseId && file.courseId !== data.courseId) throw new Error('course');
      const known = new Map(data.items.map((it) => [it.key, it]));
      const list: TrChange[] = [];
      for (const it of file.items) {
        const cur = known.get(it.key);
        if (!cur || !it.versions) continue;
        for (const lang of Object.keys(cur.versions) as TrLang[]) {
          const text = it.versions[lang]?.text;
          if (typeof text === 'string' && text.trim()) list.push({ key: it.key, lang, text });
        }
      }
      if (!list.length) throw new Error('empty');
      return save(list);
    }).catch((e: Error) => {
      const why = e?.message === 'course' ? t('courseTr.importOtherCourse', 'This file belongs to another course.')
        : e?.message === 'empty' ? t('courseTr.importEmpty', 'This file has no translations to import.')
        : t('courseTr.importBad', 'This is not a translations file from this platform.');
      message.error(why);
    });
  };

  /** "Lesson 2.3 · text" → in the reader's language. */
  const labelOf = (it: TrItem) => {
    const field = it.key.split('.').pop() || '';
    const fieldName = t(`courseTr.field.${field}`, field);
    const m = it.label.match(/^(Module|Lesson) ([\d.]+) · /);
    if (!m) return fieldName;
    const part = m[1] === 'Module'
      ? t('courseTr.module', 'Module {{n}}', { n: m[2] })
      : t('courseTr.lesson', 'Lesson {{n}}', { n: m[2] });
    return `${part} · ${fieldName}`;
  };

  const items = (data?.items ?? []).filter((it) => filter === 'all'
    || Object.values(it.versions).some((v) => v && !v.reviewed));
  const todo = (data?.items ?? []).filter((it) => Object.values(it.versions).some((v) => v && !v.reviewed)).length;

  return (
    <LuxuryDashboardLayout>
      <div className="ctr">
        <div className="lx-card ctr-head">
          <div className="ctr-head__text">
            <p className="ctr-eyebrow">{t('courseTr.eyebrow', 'Translations')}</p>
            <h1 className="ctr-title">{data?.courseTitle || '…'}</h1>
            <p className="ctr-lead">
              {t('courseTr.lead', 'Type your course in English: the platform translates it into French and Arabic by itself. Read the translations here, fix what is wrong, and mark the good ones as checked. A checked translation is never replaced.')}
            </p>
          </div>
          <div className="ctr-head__tools">
            <button type="button" className="lx-btn lx-btn-outline lx-btn-sm" onClick={download} disabled={!data}>
              {t('courseTr.download', 'Download for polishing')}
            </button>
            <button type="button" className="lx-btn lx-btn-outline lx-btn-sm" onClick={() => fileRef.current?.click()} disabled={!data || saving}>
              {t('courseTr.import', 'Import polished file')}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importFile(f); }}
            />
          </div>
        </div>

        {error && <div className="lx-card ctr-msg">{error}</div>}
        {!data && !error && <div className="lx-card ctr-msg">{t('courseTr.loading', 'Loading translations…')}</div>}

        {data && (
          <div className="ctr-bar" role="tablist">
            <button type="button" role="tab" aria-selected={filter === 'all'} className="ctr-tab" onClick={() => setFilter('all')}>
              {t('courseTr.all', 'All texts')} <span>{data.items.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={filter === 'todo'} className="ctr-tab" onClick={() => setFilter('todo')}>
              {t('courseTr.todo', 'To check')} <span>{todo}</span>
            </button>
            {pending && <span className="ctr-pending">{t('courseTr.translating', 'The translator is still working; new translations appear by themselves.')}</span>}
          </div>
        )}

        {data && items.length === 0 && (
          <div className="lx-card ctr-msg">{t('courseTr.allChecked', 'Every translation of this course is checked.')}</div>
        )}

        {items.map((it) => (
          <section key={it.key} className="lx-card ctr-item">
            <header className="ctr-item__head">
              <h2 className="ctr-item__label">{labelOf(it)}</h2>
              <span className="ctr-item__from">{t('courseTr.original', 'Original')} · {LANG_NAME[it.sourceLang]}</span>
            </header>
            <p className="ctr-source" dir="auto">{it.source}</p>
            <div className="ctr-versions">
              {(Object.entries(it.versions) as [TrLang, { text: string | null; reviewed: boolean }][]).map(([lang, v]) => {
                const k = draftKey(it.key, lang);
                const value = k in drafts ? drafts[k] : (v.text ?? '');
                const edited = k in drafts && drafts[k].trim() !== (v.text ?? '').trim();
                const rows = Math.min(14, Math.max(2, Math.ceil(value.length / 70) + (value.match(/\n/g)?.length ?? 0)));
                const id = `ctr-${it.key}-${lang}`;
                return (
                  <div key={lang} className="ctr-version">
                    <div className="ctr-version__top">
                      <label htmlFor={id} className="ctr-version__lang" lang={lang}>{LANG_NAME[lang]}</label>
                      <span className={`ctr-chip ${v.text == null ? 'is-wait' : v.reviewed ? 'is-ok' : 'is-machine'}`}>
                        {v.text == null ? t('courseTr.chipWait', 'Translating…')
                          : v.reviewed ? t('courseTr.chipChecked', 'Checked')
                          : t('courseTr.chipMachine', 'Machine')}
                      </span>
                    </div>
                    <textarea
                      id={id}
                      className="ctr-input"
                      dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      lang={lang}
                      rows={rows}
                      value={value}
                      placeholder={v.text == null ? t('courseTr.waitPlaceholder', 'The translation will appear here. You can also type it yourself.') : ''}
                      onChange={(e) => setDrafts((d) => ({ ...d, [k]: e.target.value }))}
                    />
                    {!v.reviewed && v.text != null && !edited && (
                      <button type="button" className="ctr-good" disabled={saving}
                        onClick={() => save([{ key: it.key, lang, text: v.text as string }])}>
                        {t('courseTr.looksGood', 'Looks good')}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {changes.length > 0 && (
          <div className="ctr-save" role="region" aria-label={t('courseTr.saveRegion', 'Unsaved changes')}>
            <span>{t('courseTr.unsaved', '{{count}} changes not saved', { count: changes.length })}</span>
            <div className="ctr-save__btns">
              <button type="button" className="lx-btn lx-btn-outline lx-btn-sm" onClick={() => setDrafts({})} disabled={saving}>
                {t('courseTr.discard', 'Undo')}
              </button>
              <button type="button" className="lx-btn lx-btn-gold lx-btn-sm" onClick={() => save(changes)} disabled={saving}>
                {saving ? t('courseTr.saving', 'Saving…') : t('courseTr.save', 'Save')}
              </button>
            </div>
          </div>
        )}
      </div>
    </LuxuryDashboardLayout>
  );
};

export default CourseTranslations;
