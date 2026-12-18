import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAppSelector } from '../../core/redux/hooks';
import { CONTACT_PATH, HELP_ARTICLES, HELP_CATS, HelpArticle, HelpCat, L, Lang, TICKETS_PATH, TicketCategory } from './helpArticles';
import { searchHelp, suggestFor } from './helpSearch';
import './help.css';

/**
 * Help assistant: a floating bubble that answers members' common questions
 * from a written guide (no AI, nothing leaves the site), searchable in
 * English, French, Arabic and Darija. When the answer is not enough it opens
 * a support ticket (visitors: the contact form).
 */

const UI: Record<string, L> = {
  open:      { en: 'Help', fr: 'Aide', ar: 'مساعدة' },
  title:     { en: 'How can we help?', fr: 'Comment pouvons-nous aider ?', ar: 'كيف يمكننا مساعدتك؟' },
  sub:       { en: 'Type your question, in any language', fr: 'Écrivez votre question, dans la langue de votre choix', ar: 'اكتب سؤالك بأي لغة، حتى بالدارجة' },
  search:    { en: 'e.g. my video won\'t play', fr: 'ex. ma vidéo ne se lance pas', ar: 'مثال: الفيديو ما خدامش' },
  close:     { en: 'Close', fr: 'Fermer', ar: 'إغلاق' },
  back:      { en: 'Back', fr: 'Retour', ar: 'رجوع' },
  suggested: { en: 'Suggested for you', fr: 'Suggestions pour vous', ar: 'مقترح لك' },
  topics:    { en: 'Browse by topic', fr: 'Parcourir par thème', ar: 'تصفّح حسب الموضوع' },
  results:   { en: 'Answers', fr: 'Réponses', ar: 'الأجوبة' },
  none:      { en: 'No answer found for that. Try other words, or write to us on WhatsApp.', fr: 'Aucune réponse trouvée. Essayez d\'autres mots, ou écrivez-nous sur WhatsApp.', ar: 'لم نجد جواباً لهذا. جرّب كلمات أخرى، أو راسلنا على واتساب.' },
  helped:    { en: 'Did this solve your problem?', fr: 'Cela a-t-il résolu votre problème ?', ar: 'هل حلّ هذا مشكلتك؟' },
  yes:       { en: 'Yes, thanks', fr: 'Oui, merci', ar: 'نعم، شكراً' },
  no:        { en: 'No', fr: 'Non', ar: 'لا' },
  glad:      { en: 'Glad it helped. Happy baking!', fr: 'Ravis d\'avoir aidé. Bonne pâtisserie !', ar: 'سعداء بمساعدتك. حلويات موفقة!' },
  sorry:     { en: 'Sorry about that. Open a ticket and the team will sort it out with you.', fr: 'Désolés. Ouvrez un ticket et l\'équipe réglera cela avec vous.', ar: 'نعتذر عن ذلك. افتح تذكرة وسيحلّ الفريق المشكلة معك.' },
  sorryVisitor: { en: 'Sorry about that. Write to us with the contact form and we will sort it out with you.', fr: 'Désolés. Écrivez-nous avec le formulaire de contact et nous réglerons cela avec vous.', ar: 'نعتذر عن ذلك. راسلنا عبر استمارة التواصل وسنحلّ المشكلة معك.' },
  ticket:    { en: 'Open a support ticket', fr: 'Ouvrir un ticket', ar: 'فتح تذكرة دعم' },
  contact:   { en: 'Contact us', fr: 'Nous contacter', ar: 'تواصل معنا' },
  stuck:     { en: 'Still stuck?', fr: 'Toujours bloqué ?', ar: 'ما زلت عالقاً؟' },
};

/** Pages where the bubble would cover the content that matters. */
const HIDDEN = [/^\/lives\/[^/]+\/watch/, /^\/ebooks\/[^/]+\/read/, /^\/course\/course-watch/, /^\/course\/add-course/];
const STAFF = ['ADMIN', 'INSTRUCTOR', 'BRAND'];

type View = { kind: 'home' } | { kind: 'cat'; cat: HelpCat } | { kind: 'article'; a: HelpArticle; from: View };

const TICKET_OF: Record<HelpCat, TicketCategory> = {
  account: 'ACCOUNT_ISSUES', membership: 'PAYMENT_ISSUES', courses: 'COURSE_ACCESS', lives: 'TECHNICAL_ISSUES',
  progress: 'COURSE_ACCESS', tools: 'GENERAL_INQUIRY', boutique: 'GENERAL_INQUIRY', app: 'TECHNICAL_ISSUES',
};

const HelpAssistant: React.FC<{ variant?: 'public' | 'dashboard' }> = ({ variant = 'public' }) => {
  const { i18n } = useTranslation();
  const lang: Lang = (i18n.language || 'en').startsWith('ar') ? 'ar' : (i18n.language || '').startsWith('fr') ? 'fr' : 'en';
  const tx = (x: L) => x[lang];
  const { pathname } = useLocation();
  const user = useAppSelector((s) => s.auth.user) as any;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View>({ kind: 'home' });
  const [vote, setVote] = useState<'yes' | 'no' | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fabRef = useRef<HTMLButtonElement>(null);

  const member = !!user && (
    STAFF.includes(user.role) ||
    (user.subscriptionStatus === 'ACTIVE' && (!user.subscriptionEndDate || new Date(user.subscriptionEndDate).getTime() > Date.now()))
  );
  const suggested = useMemo(() => suggestFor(pathname, member, !!user), [pathname, member, user]);
  const results = useMemo(() => (query.trim() ? searchHelp(query) : null), [query]);

  // Close when the page changes (an action link was followed).
  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); fabRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    // Focus the search box on computers; on phones it would pop the keyboard over the answers.
    if (window.matchMedia('(min-width: 768px)').matches) setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => { panelRef.current?.querySelector('.hx-body')?.scrollTo(0, 0); setVote(null); }, [view, results]);

  if (HIDDEN.some((r) => r.test(pathname))) return null;
  if (user && STAFF.includes(user.role)) return null;

  const openArticle = (a: HelpArticle) => setView({ kind: 'article', a, from: view.kind === 'article' ? { kind: 'home' } : view });
  const goBack = () => {
    if (view.kind === 'article') setView(view.from);
    else setView({ kind: 'home' });
  };

  const ArticleRow: React.FC<{ a: HelpArticle }> = ({ a }) => (
    <button type="button" className="hx-row" onClick={() => openArticle(a)}>
      <span>{tx(a.title)}</span>
      <i className="isax isax-arrow-right-3" aria-hidden="true" />
    </button>
  );

  const showingArticle = view.kind === 'article';

  /** "Still stuck": a ticket prefilled with the question (signed in), or the contact form (visitors). */
  const HandOff: React.FC<{ a?: HelpArticle }> = ({ a }) => (
    user ? (
      <Link className="hx-ticket" to={TICKETS_PATH} onClick={() => setOpen(false)}
        state={{ newTicket: { subject: a ? tx(a.title) : '', category: a ? (a.ticket || TICKET_OF[a.cat]) : 'GENERAL_INQUIRY' } }}>
        <i className="isax isax-ticket" aria-hidden="true" />{tx(UI.ticket)}
      </Link>
    ) : (
      <Link className="hx-ticket" to={CONTACT_PATH} onClick={() => setOpen(false)}>
        <i className="isax isax-messages-3" aria-hidden="true" />{tx(UI.contact)}
      </Link>
    )
  );

  let body: React.ReactNode;
  if (results && view.kind !== 'article') {
    body = (
      <section>
        <h3 className="hx-h">{tx(UI.results)}</h3>
        {results.length ? results.map((a) => <ArticleRow key={a.id} a={a} />) : <p className="hx-empty">{tx(UI.none)}</p>}
      </section>
    );
  } else if (view.kind === 'article') {
    const a = view.a;
    body = (
      <article className="hx-article">
        <h3 className="hx-atitle">{tx(a.title)}</h3>
        <ol className="hx-steps">
          {a.steps.map((s, i) => <li key={i}>{tx(s)}</li>)}
        </ol>
        {a.note && <p className="hx-note">{tx(a.note)}</p>}
        {a.action && (
          <Link to={a.action.to} className="hx-action" onClick={() => setOpen(false)}>
            {tx(a.action.label)}
            <i className="isax isax-arrow-right-3" aria-hidden="true" />
          </Link>
        )}
        <div className="hx-vote" aria-live="polite">
          {vote === null && (
            <>
              <span>{tx(UI.helped)}</span>
              <div className="hx-vote-btns">
                <button type="button" onClick={() => setVote('yes')}>{tx(UI.yes)}</button>
                <button type="button" onClick={() => setVote('no')}>{tx(UI.no)}</button>
              </div>
            </>
          )}
          {vote === 'yes' && <span className="hx-glad">{tx(UI.glad)}</span>}
          {vote === 'no' && (
            <>
              <span>{tx(user ? UI.sorry : UI.sorryVisitor)}</span>
              <HandOff a={a} />
            </>
          )}
        </div>
      </article>
    );
  } else if (view.kind === 'cat') {
    const cat = HELP_CATS.find((c) => c.id === view.cat)!;
    body = (
      <section>
        <h3 className="hx-h">{tx(cat.label)}</h3>
        {HELP_ARTICLES.filter((a) => a.cat === view.cat).map((a) => <ArticleRow key={a.id} a={a} />)}
      </section>
    );
  } else {
    body = (
      <>
        <section>
          <h3 className="hx-h">{tx(UI.suggested)}</h3>
          {suggested.map((a) => <ArticleRow key={a.id} a={a} />)}
        </section>
        <section>
          <h3 className="hx-h">{tx(UI.topics)}</h3>
          <div className="hx-cats">
            {HELP_CATS.map((c) => (
              <button type="button" key={c.id} className="hx-cat" onClick={() => setView({ kind: 'cat', cat: c.id })}>
                <i className={`isax ${c.icon}`} aria-hidden="true" />
                <span>{tx(c.label)}</span>
              </button>
            ))}
          </div>
        </section>
      </>
    );
  }

  const canGoBack = view.kind !== 'home' && !(results && view.kind !== 'article');

  return (
    <div className={`hx hx--${variant}`} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      {open && <div className="hx-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      {open && (
        <div className="hx-panel" role="dialog" aria-modal="true" aria-label={tx(UI.title)} ref={panelRef} lang={lang}>
          <header className="hx-head">
            <div className="hx-headrow">
              {canGoBack ? (
                <button type="button" className="hx-icon" onClick={goBack} aria-label={tx(UI.back)}>
                  <i className="isax isax-arrow-left" aria-hidden="true" />
                </button>
              ) : <span className="hx-mark" aria-hidden="true">?</span>}
              <div className="hx-titles">
                <h2>{tx(UI.title)}</h2>
                <p>{tx(UI.sub)}</p>
              </div>
              <button type="button" className="hx-icon" onClick={() => setOpen(false)} aria-label={tx(UI.close)}>
                <i className="isax isax-close-circle" aria-hidden="true" />
              </button>
            </div>
            {!showingArticle && (
              <label className="hx-search">
                <i className="isax isax-search-normal-1" aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(e) => { setQuery(e.target.value); if (view.kind !== 'home') setView({ kind: 'home' }); }}
                  placeholder={tx(UI.search)}
                  aria-label={tx(UI.search)}
                  enterKeyHint="search"
                />
              </label>
            )}
          </header>
          <div className="hx-body">{body}</div>
          {/* after "No" the article already offers the ticket: no second button */}
          {!(view.kind === 'article' && vote === 'no') && (
            <footer className="hx-foot">
              <span>{tx(UI.stuck)}</span>
              <HandOff a={view.kind === 'article' ? view.a : undefined} />
            </footer>
          )}
        </div>
      )}
      <button
        type="button"
        ref={fabRef}
        className={`hx-fab${open ? ' is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={tx(open ? UI.close : UI.open)}
        title={tx(UI.open)}
      >
        <i className={`isax ${open ? 'isax-close-circle' : 'isax-message-question'}`} aria-hidden="true" />
      </button>
    </div>
  );
};

export default HelpAssistant;
