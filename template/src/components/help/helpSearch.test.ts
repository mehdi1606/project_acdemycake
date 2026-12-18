import { normalize, searchHelp, suggestFor } from './helpSearch';
import { HELP_ARTICLES } from './helpArticles';

describe('normalize', () => {
  test('folds accents, Arabic variants and punctuation', () => {
    expect(normalize('Vidéo ?!')).toBe('video');
    expect(normalize('إشتراك')).toBe('اشتراك');
    expect(normalize('الشهادةُ')).toBe('الشهاده');
  });
});

describe('searchHelp finds the right article first', () => {
  test.each([
    ['my video is not playing', 'video-not-playing'],
    ['la vidéo ne marche pas', 'video-not-playing'],
    ['الفيديو ماخدامش', 'video-not-playing'],
    ['lvideo makhdamch', 'video-not-playing'],
    ['I forgot my password', 'forgot-password'],
    ['nsit lmot de passe', 'forgot-password'],
    ['نسيت كلمة السر', 'forgot-password'],
    ['خلصت ومازال مسدود', 'paid-still-locked'],
    ["j'ai payé mais toujours bloqué", 'paid-still-locked'],
    ['ma carte est refusée', 'card-refused'],
    ['الكارط ماقبلاتش', 'card-refused'],
    ['how to cancel my subscription', 'cancel'],
    ['résilier abonnement', 'cancel'],
    ['بشحال الاشتراك', 'how-subscribe'],
    ['comment avoir mon certificat', 'certificate'],
    ['فين الشهادة ديالي', 'certificate'],
    ['réserver une place live', 'live-book'],
    ['نحجز بلاصة فاللايف', 'live-book'],
    ['poser une question au chef', 'live-questions'],
    ['gelatin bloom converter', 'chef-tools'],
    ['prix de vente devis client', 'my-business'],
    ['livraison boutique', 'boutique-order'],
    ['can I download the videos', 'download-screenshots'],
    ['البطاقة الصفراء', 'download-screenshots'],
    ['verification email not received', 'verify-email'],
    ['installer application', 'install-app'],
    ['changer la langue', 'language'],
    ['open a support ticket', 'contact'],
    ['نفتح تذكرة', 'contact'],
  ])('%s → %s', (q: string, id: string) => {
    const r = searchHelp(q);
    expect(r.length > 0 ? r[0].id : 'nothing').toBe(id);
  });

  test('gibberish finds nothing', () => {
    expect(searchHelp('zzqx wvvk').length).toBe(0);
    expect(searchHelp('   ').length).toBe(0);
  });
});

describe('suggestFor', () => {
  test('puts page articles first and never repeats', () => {
    const s = suggestFor('/lives', true, true);
    expect(s[0].cat).toBe('lives');
    expect(new Set(s.map((a) => a.id)).size).toBe(s.length);
    expect(s.length).toBe(4);
  });
  test('non-members see how to subscribe', () => {
    expect(suggestFor('/student/student-dashboard', false, true)[0].id).toBe('how-subscribe');
  });
  test('visitors on login see sign-in help', () => {
    expect(['verify-email', 'forgot-password'].includes(suggestFor('/login', false, false)[0].id)).toBe(true);
  });
});

describe('articles', () => {
  test('every article is complete in the three languages', () => {
    for (const a of HELP_ARTICLES) {
      for (const l of ['en', 'fr', 'ar'] as const) {
        expect(!!a.title[l] && a.steps.every((s) => !!s[l]) && (!a.action || !!a.action.label[l])).toBe(true);
      }
    }
  });
  test('ids are unique', () => {
    expect(new Set(HELP_ARTICLES.map((a) => a.id)).size).toBe(HELP_ARTICLES.length);
  });
});
