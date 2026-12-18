/**
 * The help assistant's guide: short answers to the questions members ask most,
 * in English, French and Arabic. Every answer describes how the platform really
 * works today; when something changes in the app, change the article here too.
 *
 * `keys` are extra search words in every language, Darija included (Arabic
 * script and Latin "arabizi"), so a member can type the problem their own way.
 */

export type Lang = 'en' | 'fr' | 'ar';
export type L = Record<Lang, string>;

export type HelpCat = 'account' | 'membership' | 'courses' | 'lives' | 'progress' | 'tools' | 'boutique' | 'app';

export interface HelpArticle {
  id: string;
  cat: HelpCat;
  title: L;
  steps: L[];
  note?: L;
  action?: { to: string; label: L };
  /** Category of the support ticket opened from this article (default: from its topic). */
  ticket?: TicketCategory;
  /** Path prefixes where this article is suggested first. */
  pages?: string[];
  keys: string;
}

/** Where "still stuck" leads: a support ticket in the member's account (visitors: the contact form). */
export const TICKETS_PATH = '/student/student-tickets';
export const CONTACT_PATH = '/pages/contact-us';
export type TicketCategory = 'PAYMENT_ISSUES' | 'TECHNICAL_ISSUES' | 'COURSE_ACCESS' | 'ACCOUNT_ISSUES' | 'GENERAL_INQUIRY';

export const HELP_CATS: { id: HelpCat; icon: string; label: L }[] = [
  { id: 'account',    icon: 'isax-user',          label: { en: 'Account & sign-in', fr: 'Compte et connexion', ar: 'الحساب وتسجيل الدخول' } },
  { id: 'membership', icon: 'isax-card',          label: { en: 'Membership & payment', fr: 'Abonnement et paiement', ar: 'الاشتراك والدفع' } },
  { id: 'courses',    icon: 'isax-video-play',    label: { en: 'Courses & videos', fr: 'Cours et vidéos', ar: 'الدورات والفيديوهات' } },
  { id: 'lives',      icon: 'isax-video',         label: { en: 'Lives', fr: 'Lives', ar: 'البث المباشر' } },
  { id: 'progress',   icon: 'isax-medal-star',    label: { en: 'Certificates & badges', fr: 'Certificats et badges', ar: 'الشهادات والأوسمة' } },
  { id: 'tools',      icon: 'isax-cake',    label: { en: 'Chef tools & My Business', fr: 'Outils et Mon activité', ar: 'أدوات الشيف ومشروعي' } },
  { id: 'boutique',   icon: 'isax-shopping-cart',          label: { en: 'Boutique', fr: 'Boutique', ar: 'المتجر' } },
  { id: 'app',        icon: 'isax-mobile',        label: { en: 'App & notifications', fr: 'Application et notifications', ar: 'التطبيق والإشعارات' } },
];

export const HELP_ARTICLES: HelpArticle[] = [
  /* ───────── Account ───────── */
  {
    id: 'forgot-password',
    cat: 'account',
    title: { en: 'I forgot my password', fr: "J'ai oublié mon mot de passe", ar: 'نسيت كلمة المرور' },
    steps: [
      { en: 'On the sign-in page, tap "Forgot password".', fr: 'Sur la page de connexion, touchez « Mot de passe oublié ? ».', ar: 'في صفحة تسجيل الدخول، اضغط على «نسيتم كلمة المرور؟».' },
      { en: 'Type the email address you registered with and send.', fr: "Saisissez l'adresse e-mail de votre inscription et envoyez.", ar: 'اكتب البريد الإلكتروني الذي سجلت به ثم أرسل.' },
      { en: 'Open the email we send you and choose a new password. Look in Spam or Promotions if it is not in your inbox.', fr: "Ouvrez l'e-mail reçu et choisissez un nouveau mot de passe. Regardez dans Spam ou Promotions s'il n'est pas dans la boîte de réception.", ar: 'افتح الرسالة التي نرسلها لك واختر كلمة مرور جديدة. إذا لم تجدها في البريد الوارد، ابحث في Spam أو Promotions.' },
    ],
    action: { to: '/forgot-password', label: { en: 'Reset my password', fr: 'Réinitialiser mon mot de passe', ar: 'إعادة تعيين كلمة المرور' } },
    pages: ['/login'],
    keys: 'password mot de passe oublie forgot reset mdp code كلمة السر نسيت المودباس المودپاس نسيت الكود ma3reftch lmot de passe nsit code passe',
  },
  {
    id: 'verify-email',
    cat: 'account',
    title: { en: '"Please verify your email" when I sign in', fr: '« Veuillez vérifier votre e-mail » à la connexion', ar: '«يرجى تأكيد بريدك الإلكتروني» عند الدخول' },
    steps: [
      { en: 'After registering, we send you an email with a verification link. Open it and tap the link: your account is activated.', fr: "Après l'inscription, nous vous envoyons un e-mail avec un lien de vérification. Ouvrez-le et touchez le lien : votre compte est activé.", ar: 'بعد التسجيل نرسل لك رسالة فيها رابط التأكيد. افتحها واضغط على الرابط فيتفعّل حسابك.' },
      { en: 'Not in your inbox? Look in Spam or Promotions.', fr: "Pas dans la boîte de réception ? Regardez dans Spam ou Promotions.", ar: 'لم تجدها؟ ابحث في Spam أو Promotions.' },
      { en: 'The link is valid for 24 hours. If it expired, use "Resend link" on the verification page to get a new one.', fr: 'Le lien est valable 24 heures. S\'il a expiré, utilisez « Renvoyer le lien » sur la page de vérification.', ar: 'الرابط صالح لمدة 24 ساعة. إذا انتهت صلاحيته، اضغط «إعادة إرسال الرابط» في صفحة التأكيد للحصول على رابط جديد.' },
    ],
    pages: ['/login', '/register', '/verify-email'],
    keys: 'verify verification email mail activer activation confirmer lien link expired spam تأكيد الإيميل الايميل تفعيل الحساب ماوصلنيش ميساج ماجانيش email majanich ma wslnich',
  },
  {
    id: 'profile-photo',
    cat: 'account',
    title: { en: 'Why must I add a profile photo?', fr: 'Pourquoi dois-je ajouter une photo de profil ?', ar: 'لماذا يجب إضافة صورة شخصية؟' },
    steps: [
      { en: 'A profile photo is required for every member: it keeps the community and the lives friendly and safe.', fr: 'Une photo de profil est obligatoire pour chaque membre : elle garde la communauté et les lives conviviaux et sûrs.', ar: 'الصورة الشخصية إلزامية لكل عضو، فهي تجعل المجتمع والبث المباشر أكثر أماناً ووداً.' },
      { en: 'Add it from the window that appears, or from your profile. A clear photo of you, or of one of your cakes, works.', fr: 'Ajoutez-la depuis la fenêtre qui s\'affiche ou depuis votre profil. Une photo claire de vous ou de l\'un de vos gâteaux convient.', ar: 'أضفها من النافذة التي تظهر لك أو من ملفك الشخصي. تصلح صورة واضحة لك أو لإحدى كعكاتك.' },
    ],
    action: { to: '/student/student-profile', label: { en: 'Open my profile', fr: 'Ouvrir mon profil', ar: 'فتح ملفي الشخصي' } },
    keys: 'photo avatar picture image profil profile tswira tsawer صورة الصورة البروفايل profil',
  },
  {
    id: 'language',
    cat: 'account',
    title: { en: 'How do I change the language?', fr: 'Comment changer la langue ?', ar: 'كيف أغيّر اللغة؟' },
    steps: [
      { en: 'Use the language button at the top of the page (EN / FR / ع) and pick English, French or Arabic.', fr: 'Utilisez le bouton de langue en haut de la page (EN / FR / ع) et choisissez anglais, français ou arabe.', ar: 'استعمل زر اللغة في أعلى الصفحة (EN / FR / ع) واختر الإنجليزية أو الفرنسية أو العربية.' },
      { en: 'The whole site switches at once, and your choice is remembered on this device.', fr: 'Tout le site change aussitôt, et votre choix est mémorisé sur cet appareil.', ar: 'يتغيّر الموقع كله فوراً، ويُحفظ اختيارك على هذا الجهاز.' },
    ],
    keys: 'language langue langage arabic arabe french francais english anglais اللغة لغة العربية الفرنسية الانجليزية lougha tbdel',
  },

  /* ───────── Membership & payment ───────── */
  {
    id: 'how-subscribe',
    cat: 'membership',
    title: { en: 'How do I become a member?', fr: 'Comment devenir membre ?', ar: 'كيف أصبح عضواً؟' },
    steps: [
      { en: 'Open the Pricing page and choose your plan.', fr: 'Ouvrez la page Tarifs et choisissez votre formule.', ar: 'افتح صفحة الأسعار واختر الباقة المناسبة.' },
      { en: 'Pay by bank card (secure CMI page) or with PayPal when it is offered.', fr: 'Payez par carte bancaire (page sécurisée CMI) ou avec PayPal lorsqu\'il est proposé.', ar: 'ادفع بالبطاقة البنكية (صفحة CMI الآمنة) أو عبر PayPal عندما يكون متاحاً.' },
      { en: 'On the card page, do not refresh or close the tab until you come back to the site. If that happens, simply start again: you are not charged for an unfinished payment.', fr: 'Sur la page de paiement, ne rafraîchissez pas et ne fermez pas l\'onglet avant de revenir sur le site. Si cela arrive, recommencez simplement : un paiement non terminé n\'est pas débité.', ar: 'في صفحة الدفع لا تحدّث الصفحة ولا تغلقها حتى تعود إلى الموقع. إذا حدث ذلك، ابدأ من جديد ببساطة: الدفع غير المكتمل لا يُخصم.' },
      { en: 'Your membership unlocks every course, the lives, the chef tools and My Business.', fr: 'Votre abonnement débloque tous les cours, les lives, les outils et Mon activité.', ar: 'الاشتراك يفتح لك جميع الدورات والبث المباشر وأدوات الشيف ومشروعي.' },
    ],
    action: { to: '/pages/pricing-plan', label: { en: 'See the plans', fr: 'Voir les formules', ar: 'عرض الباقات' } },
    pages: ['/pages/pricing-plan'],
    keys: 'subscribe subscription member membership premium abonnement abonner payer prix price tarif plan الاشتراك اشتراك نشترك الثمن بشحال شحال الثمن العضوية بريميوم bchhal chhal nachtarek abonnement',
  },
  {
    id: 'paid-still-locked',
    cat: 'membership',
    title: { en: 'I paid but my access is still locked', fr: "J'ai payé mais mon accès est toujours bloqué", ar: 'دفعت ولكن الوصول ما زال مغلقاً' },
    steps: [
      { en: 'Confirmation can take a few minutes. Wait a moment, then reload the page.', fr: 'La confirmation peut prendre quelques minutes. Patientez un instant puis rechargez la page.', ar: 'قد يستغرق التأكيد بضع دقائق. انتظر قليلاً ثم أعد تحميل الصفحة.' },
      { en: 'Sign out and sign in again, then open My Subscription: your plan and its dates appear there.', fr: 'Déconnectez-vous puis reconnectez-vous, et ouvrez Mon abonnement : votre formule et ses dates y apparaissent.', ar: 'سجّل الخروج ثم ادخل من جديد، وافتح «اشتراكي»: ستظهر باقتك وتواريخها هناك.' },
      { en: 'Still locked after 30 minutes? Open a support ticket with the date, the amount and the payment reference from your receipt or payment email. We activate it by hand.', fr: 'Toujours bloqué après 30 minutes ? Ouvrez un ticket d\'assistance avec la date, le montant et la référence indiqués sur votre reçu ou l\'e-mail de paiement. Nous l\'activons à la main.', ar: 'ما زال مغلقاً بعد 30 دقيقة؟ افتح تذكرة دعم واكتب فيها التاريخ والمبلغ ورقم العملية الموجود في الوصل أو في رسالة الدفع، وسنفعّله يدوياً.' },
    ],
    note: { en: 'A payment that failed or was not finished is not charged. With PayPal, any amount taken is refunded automatically.', fr: 'Un paiement échoué ou non terminé n\'est pas débité. Avec PayPal, tout montant prélevé est remboursé automatiquement.', ar: 'الدفع الفاشل أو غير المكتمل لا يُخصم. ومع PayPal يُسترجع أي مبلغ تلقائياً.' },
    action: { to: '/student/student-subscription', label: { en: 'Open My Subscription', fr: 'Ouvrir Mon abonnement', ar: 'فتح اشتراكي' } },
    keys: 'paid payment payé paiement locked bloqué cadenas still not working access accès activé activate خلصت دفعت مازال مسدود مقفول ماتفعلش ماخدامش الاشتراك khlst khalasst msdoud mqfoul matf3alch',
  },
  {
    id: 'card-refused',
    cat: 'membership',
    title: { en: 'My card was refused', fr: 'Ma carte a été refusée', ar: 'تم رفض بطاقتي' },
    steps: [
      { en: 'Check that your card is enabled for online payments (many Moroccan banks need you to switch this on in the bank app).', fr: 'Vérifiez que votre carte est activée pour les paiements en ligne (beaucoup de banques marocaines demandent de l\'activer dans leur application).', ar: 'تأكد أن بطاقتك مفعّلة للدفع عبر الإنترنت (كثير من البنوك المغربية تطلب تفعيل ذلك من تطبيق البنك).' },
      { en: 'Enter the security code your bank sends by SMS on the payment page.', fr: 'Saisissez le code de sécurité envoyé par SMS par votre banque sur la page de paiement.', ar: 'أدخل رمز الأمان الذي يرسله لك البنك عبر SMS في صفحة الدفع.' },
      { en: 'Still refused? Try PayPal when it is offered, or another card, or call your bank.', fr: 'Toujours refusée ? Essayez PayPal s\'il est proposé, une autre carte, ou appelez votre banque.', ar: 'ما زالت مرفوضة؟ جرّب PayPal إن كان متاحاً، أو بطاقة أخرى، أو اتصل بالبنك.' },
    ],
    keys: 'card carte refused refusée declined error erreur bank banque cmi sms code paiement echoue البطاقة الكارط الكارت رفض ماقبلاتش البنك lkart makblatch refus',
  },
  {
    id: 'cancel',
    cat: 'membership',
    title: { en: 'How do I cancel my membership?', fr: 'Comment résilier mon abonnement ?', ar: 'كيف ألغي اشتراكي؟' },
    steps: [
      { en: 'Open My Subscription and tap "Cancel Plan".', fr: 'Ouvrez Mon abonnement et touchez « Résilier ».', ar: 'افتح «اشتراكي» واضغط «إلغاء الخطة».' },
      { en: 'Your access stays active until the end of the period you paid for.', fr: 'Votre accès reste actif jusqu\'à la fin de la période payée.', ar: 'يبقى وصولك مفعّلاً حتى نهاية المدة التي دفعتها.' },
      { en: 'Changed your mind? Tap "Reactivate" on the same page at any time.', fr: 'Vous changez d\'avis ? Touchez « Réactiver » sur la même page à tout moment.', ar: 'غيّرت رأيك؟ اضغط «إعادة التفعيل» في نفس الصفحة في أي وقت.' },
    ],
    action: { to: '/student/student-subscription', label: { en: 'Open My Subscription', fr: 'Ouvrir Mon abonnement', ar: 'فتح اشتراكي' } },
    keys: 'cancel annuler résilier resilier stop arreter unsubscribe désabonner الغاء إلغاء نحبس نوقف الاشتراك nwaqef n7bes annuler',
  },

  /* ───────── Courses & videos ───────── */
  {
    id: 'video-not-playing',
    cat: 'courses',
    title: { en: "A video won't play", fr: 'Une vidéo ne se lance pas', ar: 'الفيديو لا يشتغل' },
    steps: [
      { en: 'Reload the page, then check your connection: on mobile data, move to Wi-Fi if you can.', fr: 'Rechargez la page, puis vérifiez votre connexion : en données mobiles, passez en Wi-Fi si possible.', ar: 'أعد تحميل الصفحة ثم تحقق من الاتصال: إذا كنت على بيانات الهاتف، انتقل إلى Wi-Fi إن أمكن.' },
      { en: 'Turn off any VPN, data saver or ad blocker, then try again.', fr: 'Désactivez VPN, économiseur de données ou bloqueur de publicité, puis réessayez.', ar: 'أوقف أي VPN أو موفّر البيانات أو مانع الإعلانات ثم حاول من جديد.' },
      { en: 'Use an up-to-date browser: Chrome or Safari work best. Opening the link from inside Instagram or Facebook can block videos; open it in Chrome instead.', fr: 'Utilisez un navigateur à jour : Chrome ou Safari fonctionnent le mieux. Un lien ouvert depuis Instagram ou Facebook peut bloquer les vidéos ; ouvrez-le plutôt dans Chrome.', ar: 'استعمل متصفحاً محدّثاً: Chrome أو Safari هما الأفضل. فتح الرابط من داخل إنستغرام أو فيسبوك قد يمنع الفيديو، فافتحه في Chrome.' },
      { en: 'Still blocked? Open a support ticket with the course name, the lesson and your phone model.', fr: 'Toujours bloqué ? Ouvrez un ticket d\'assistance avec le nom du cours, la leçon et le modèle de votre téléphone.', ar: 'ما زال لا يعمل؟ افتح تذكرة دعم واكتب فيها اسم الدورة والدرس ونوع هاتفك.' },
    ],
    ticket: 'TECHNICAL_ISSUES',
    pages: ['/course/course-watch', '/student/student-courses'],
    keys: 'video vidéo play lecture lire marche pas ne marche bloque loading chargement noir black screen ecran son sound الفيديو فيديو ماخدامش مابغاش يخدم واقف كيدور مابانش الصوت ماكيبانش lvideo makhdamch mabghach ykhdem waqf kaydor',
  },
  {
    id: 'course-locked',
    cat: 'courses',
    title: { en: 'Why is a course locked?', fr: 'Pourquoi un cours est-il verrouillé ?', ar: 'لماذا الدورة مقفلة؟' },
    steps: [
      { en: 'Courses are included in the membership. A free account can watch the free lessons marked as preview.', fr: 'Les cours sont inclus dans l\'abonnement. Un compte gratuit peut regarder les leçons gratuites marquées en aperçu.', ar: 'الدورات مشمولة في الاشتراك. الحساب المجاني يمكنه مشاهدة الدروس المجانية المعروضة كمعاينة.' },
      { en: 'If you are a member and still see a lock, open My Subscription to check your end date, then sign out and in again.', fr: 'Si vous êtes membre et voyez encore un cadenas, ouvrez Mon abonnement pour vérifier la date de fin, puis déconnectez-vous et reconnectez-vous.', ar: 'إذا كنت عضواً وما زلت ترى القفل، افتح «اشتراكي» لتتأكد من تاريخ الانتهاء، ثم سجّل الخروج والدخول من جديد.' },
    ],
    action: { to: '/pages/pricing-plan', label: { en: 'See the plans', fr: 'Voir les formules', ar: 'عرض الباقات' } },
    pages: ['/course/course-details'],
    keys: 'locked lock verrouillé cadenas fermé closed access accès free gratuit cours course مقفول مسدود القفل مجاني الدورة الكورس msdoud mqfoul cadenas',
  },
  {
    id: 'download-screenshots',
    cat: 'courses',
    title: { en: 'Can I download the videos or take screenshots?', fr: 'Puis-je télécharger les vidéos ou faire des captures ?', ar: 'هل يمكنني تحميل الفيديوهات أو أخذ لقطات شاشة؟' },
    steps: [
      { en: 'No. Lessons are watched online only, as many times as you like, on any device.', fr: 'Non. Les leçons se regardent uniquement en ligne, autant de fois que vous voulez, sur tous vos appareils.', ar: 'لا. الدروس تُشاهد عبر الإنترنت فقط، وبعدد المرات التي تريد، وعلى أي جهاز.' },
      { en: 'Screenshots and screen recordings of protected pages are detected. Each attempt can earn a yellow card, and 3 yellow cards lead to the account being banned.', fr: 'Les captures et enregistrements d\'écran des pages protégées sont détectés. Chaque tentative peut valoir un carton jaune, et 3 cartons jaunes entraînent le bannissement du compte.', ar: 'لقطات الشاشة وتسجيل الشاشة في الصفحات المحمية يتم رصدها. كل محاولة قد تمنحك بطاقة صفراء، و3 بطاقات صفراء تؤدي إلى حظر الحساب.' },
      { en: 'Need to keep a recipe? Write it down in your notebook or in My Business.', fr: 'Besoin de garder une recette ? Notez-la dans votre carnet ou dans Mon activité.', ar: 'تحتاج الاحتفاظ بوصفة؟ اكتبها في دفترك أو في «مشروعي».' },
    ],
    keys: 'download télécharger telecharger offline hors ligne screenshot capture record enregistrer yellow card carton jaune ban banni تحميل نحمل نسجل لقطة سكرين كابتور البطاقة الصفراء حظر tel7mil nsajjal screen',
  },
  {
    id: 'continue-progress',
    cat: 'courses',
    title: { en: 'Where do I continue my course?', fr: 'Où reprendre mon cours ?', ar: 'أين أكمل دورتي؟' },
    steps: [
      { en: 'Your progress is saved automatically after each lesson.', fr: 'Votre progression est enregistrée automatiquement après chaque leçon.', ar: 'يُحفظ تقدّمك تلقائياً بعد كل درس.' },
      { en: 'Open your dashboard: the "For you today" section takes you straight back to where you stopped. All your courses are also in My Courses.', fr: 'Ouvrez votre tableau de bord : la section « Pour vous aujourd\'hui » vous ramène là où vous vous êtes arrêté. Tous vos cours sont aussi dans Mes cours.', ar: 'افتح لوحة التحكم: قسم «لك اليوم» يعيدك مباشرة إلى حيث توقفت. وكل دوراتك موجودة أيضاً في «دوراتي».' },
    ],
    action: { to: '/student/student-courses', label: { en: 'Open My Courses', fr: 'Ouvrir Mes cours', ar: 'فتح دوراتي' } },
    keys: 'continue reprendre progress progression where où lesson leçon my courses mes cours نكمل فين وقفت التقدم الدروس ديالي nkammel fin wqaft',
  },

  /* ───────── Lives ───────── */
  {
    id: 'live-book',
    cat: 'lives',
    title: { en: 'How do I book a seat in a live?', fr: 'Comment réserver une place pour un live ?', ar: 'كيف أحجز مكاناً في البث المباشر؟' },
    steps: [
      { en: 'Open the Lives page: upcoming lives are listed with their date and time.', fr: 'Ouvrez la page Lives : les prochains lives y sont listés avec leur date et leur heure.', ar: 'افتح صفحة البث المباشر: تجد البثوث القادمة مع تاريخها ووقتها.' },
      { en: 'Tap "Book my seat". Seats are limited, so book early.', fr: 'Touchez « Réserver ma place ». Les places sont limitées : réservez tôt.', ar: 'اضغط «احجزوا مقعدي». الأماكن محدودة، فاحجز مبكراً.' },
      { en: "Can't come any more? Tap \"Cancel my seat\" on the same page so someone else can take it.", fr: 'Vous ne pouvez plus venir ? Libérez votre place sur la même page pour qu\'un autre membre la prenne.', ar: 'لن تستطيع الحضور؟ اضغط «إلغاء مقعدي» في نفس الصفحة ليأخذ مكانك عضو آخر.' },
    ],
    action: { to: '/lives', label: { en: 'Open the lives', fr: 'Ouvrir les lives', ar: 'فتح البث المباشر' } },
    pages: ['/lives'],
    keys: 'live lives réserver reserver book seat place booking direct لايف البث المباشر نحجز حجز بلاصة البلاصة lay live nhjez blassa',
  },
  {
    id: 'live-questions',
    cat: 'lives',
    title: { en: 'How do I ask the chef a question before the live?', fr: 'Comment poser une question au chef avant le live ?', ar: 'كيف أطرح سؤالاً على الشيف قبل البث؟' },
    steps: [
      { en: 'On the Lives page, open the live and tap "Ask the chef a question".', fr: 'Sur la page Lives, ouvrez le live et touchez « Poser une question au chef ».', ar: 'في صفحة البث المباشر، افتح البث واضغط «اسألوا الشيف».' },
      { en: 'Be precise: your recipe, what went wrong, and add a photo so the chef understands well.', fr: 'Soyez précis : votre recette, ce qui n\'a pas marché, et ajoutez une photo pour que le chef comprenne bien.', ar: 'كن دقيقاً: وصفتك، وما الذي لم ينجح، وأضف صورة حتى يفهم الشيف جيداً.' },
      { en: 'You can send up to three questions and edit them until the live starts.', fr: 'Vous pouvez envoyer jusqu\'à trois questions et les modifier jusqu\'au début du live.', ar: 'يمكنك إرسال ثلاثة أسئلة كحد أقصى وتعديلها حتى بداية البث.' },
    ],
    action: { to: '/lives', label: { en: 'Open the lives', fr: 'Ouvrir les lives', ar: 'فتح البث المباشر' } },
    pages: ['/lives'],
    keys: 'question questions ask poser demander chef photo image live سؤال نسول نسقسي سؤالي الشيف تصويرة nsowel nsaqsi so2al',
  },
  {
    id: 'live-join',
    cat: 'lives',
    title: { en: 'How do I join the live when it starts?', fr: 'Comment rejoindre le live quand il commence ?', ar: 'كيف أدخل البث عند بدايته؟' },
    steps: [
      { en: 'Open the Lives page: the room opens 15 minutes before the start, and a "Join the live" button appears on your booked live. Members are notified the moment the live begins if notifications are on.', fr: 'À l\'heure du début, ouvrez la page Lives : la salle ouvre 15 minutes avant le début et un bouton « Rejoindre le live » apparaît sur votre live réservé. Vous êtes prévenu dès que le live commence si les notifications sont activées.', ar: 'افتح صفحة البث المباشر: تُفتح القاعة قبل البداية بـ15 دقيقة ويظهر زر «انضموا إلى البث» على البث الذي حجزته. ويصلك إشعار لحظة بدايته إذا كانت الإشعارات مفعّلة.' },
      { en: 'The picture or sound is stuck? Reload the page and come back in.', fr: 'L\'image ou le son bloque ? Rechargez la page et revenez.', ar: 'الصورة أو الصوت متوقف؟ أعد تحميل الصفحة وادخل من جديد.' },
      { en: 'Send your questions in the chat and tick "Ask the chef" so they appear in the Questions list.', fr: 'Envoyez vos questions dans le chat et cochez « Demander au chef » pour qu\'elles apparaissent dans la liste des questions.', ar: 'أرسل أسئلتك في الدردشة وفعّل «اسأل الشيف» حتى تظهر في قائمة الأسئلة.' },
    ],
    action: { to: '/lives', label: { en: 'Open the lives', fr: 'Ouvrir les lives', ar: 'فتح البث المباشر' } },
    pages: ['/lives'],
    keys: 'join rejoindre enter entrer start commence live direct son image bloque chat ندخل نتفرج البث بدا الصوت الدردشة ndkhol ntfrej',
  },

  /* ───────── Certificates, quizzes, badges ───────── */
  {
    id: 'certificate',
    cat: 'progress',
    title: { en: 'How do I get my certificate?', fr: 'Comment obtenir mon certificat ?', ar: 'كيف أحصل على شهادتي؟' },
    steps: [
      { en: 'Certificates come from the Assignments: open My Assignments to see which courses each one covers.', fr: 'Les certificats sont liés aux Devoirs : ouvrez Mes devoirs pour voir les cours que chacun couvre.', ar: 'الشهادات مرتبطة بالواجبات: افتح «واجباتي» لترى الدورات التي يشملها كل واجب.' },
      { en: 'Finish every lesson and every quiz of those courses, then submit the assignment.', fr: 'Terminez toutes les leçons et tous les quiz de ces cours, puis rendez le devoir.', ar: 'أكمل جميع الدروس وجميع الاختبارات في تلك الدورات، ثم سلّم الواجب.' },
      { en: 'When the assignment is passed (70% or more), your certificate appears in My Certificates, ready to download and share.', fr: 'Quand le devoir est réussi (70 % ou plus), votre certificat apparaît dans Mes certificats, prêt à télécharger et partager.', ar: 'عندما تنجح في الواجب (70% أو أكثر)، تظهر شهادتك في «شهاداتي» جاهزة للتحميل والمشاركة.' },
    ],
    action: { to: '/student/student-assignments', label: { en: 'Open My Assignments', fr: 'Ouvrir Mes devoirs', ar: 'فتح واجباتي' } },
    keys: 'certificate certificat diploma diplôme attestation assignment devoir travail note 70 شهادة الشهادة دبلوم الواجب الفرض chahada diplome devoir',
  },
  {
    id: 'quiz',
    cat: 'progress',
    title: { en: 'Where is the course quiz?', fr: 'Où est le quiz du cours ?', ar: 'أين اختبار الدورة؟' },
    steps: [
      { en: 'The quiz is a lesson inside the course, usually at the end. Open the course and go to the Quiz lesson.', fr: 'Le quiz est une leçon du cours, en général à la fin. Ouvrez le cours et allez à la leçon Quiz.', ar: 'الاختبار درس داخل الدورة، غالباً في آخرها. افتح الدورة وانتقل إلى درس الاختبار.' },
      { en: 'Read each question carefully: some answers look right but are traps.', fr: 'Lisez bien chaque question : certaines réponses semblent justes mais sont des pièges.', ar: 'اقرأ كل سؤال جيداً: بعض الأجوبة تبدو صحيحة لكنها فخاخ.' },
    ],
    keys: 'quiz test exam examen questionnaire اختبار امتحان كويز الإمتحان imti7an',
  },
  {
    id: 'badges',
    cat: 'progress',
    title: { en: 'How do badges work?', fr: 'Comment fonctionnent les badges ?', ar: 'كيف تعمل الأوسمة؟' },
    steps: [
      { en: 'You earn badges as you complete courses. Each new level unlocks a new badge on your profile and in the community.', fr: 'Vous gagnez des badges en terminant des cours. Chaque nouveau niveau débloque un nouveau badge sur votre profil et dans la communauté.', ar: 'تكسب الأوسمة كلما أكملت دورات. كل مستوى جديد يفتح وساماً جديداً يظهر في ملفك وفي المجتمع.' },
      { en: 'Tap your badge at the top of the page (or Badges in the menu) to open the badge guide: it shows your current badge and what you need for the next one.', fr: 'Touchez votre badge en haut de la page (ou Badges dans le menu) pour ouvrir le guide : il montre votre badge actuel et ce qu\'il faut pour le suivant.', ar: 'اضغط على وسامك في أعلى الصفحة (أو «الأوسمة» في القائمة) لفتح دليل الأوسمة: يعرض وسامك الحالي وما تحتاجه للوسام التالي.' },
    ],
    keys: 'badge badges level niveau medal médaille gem وسام الأوسمة البادج المستوى badj',
  },

  /* ───────── Tools ───────── */
  {
    id: 'chef-tools',
    cat: 'tools',
    title: { en: 'What are the chef tools?', fr: 'Que sont les outils ?', ar: 'ما هي أدوات الشيف؟' },
    steps: [
      { en: 'Three calculators for members: Cake Servings (the right cake size for your number of guests), Recipe Scaling (adapt a recipe to another pan or quantity) and the Gelatin Converter (powder, sheets and Bloom strengths).', fr: 'Trois calculateurs pour les membres : Portions de gâteau (la bonne taille selon le nombre d\'invités), Adaptation de recette (adapter une recette à un autre moule ou une autre quantité) et le Convertisseur de gélatine (poudre, feuilles et force Bloom).', ar: 'ثلاث حاسبات للأعضاء: حصص الكعكة (الحجم المناسب لعدد الضيوف)، وتعديل الوصفة (لتكييف الوصفة مع قالب أو كمية أخرى)، ومحوّل الجيلاتين (بودرة وأوراق وقوة Bloom).' },
      { en: 'Open them from Tools in the menu.', fr: 'Ouvrez-les depuis Outils dans le menu.', ar: 'افتحها من «أدوات الشيف» في القائمة.' },
    ],
    action: { to: '/tools', label: { en: 'Open the chef tools', fr: 'Ouvrir les outils', ar: 'فتح أدوات الشيف' } },
    pages: ['/tools'],
    keys: 'tools outils calculator calculatrice portions servings scaling recette gelatin gélatine gelatine bloom أدوات الشيف حاسبة الجيلاتين الحصص الوصفة القالب adawat',
  },
  {
    id: 'my-business',
    cat: 'tools',
    title: { en: 'What is My Business?', fr: "Qu'est-ce que Mon activité ?", ar: 'ما هو «مشروعي»؟' },
    steps: [
      { en: 'Your private workspace to run your cake business: ingredients and their prices, preparations, recipes, cost and selling price, products, quotations for customers, production planning and shopping lists.', fr: 'Votre espace privé pour gérer votre activité : ingrédients et prix, préparations, recettes, coût et prix de vente, produits, devis clients, planning de production et listes de courses.', ar: 'مساحتك الخاصة لإدارة مشروعك: المكوّنات وأسعارها، التحضيرات، الوصفات، التكلفة وثمن البيع، المنتجات، عروض الأسعار للزبائن، تخطيط الإنتاج وقوائم المشتريات.' },
      { en: 'Start with "Load the example" to see how everything connects, then add your own ingredients.', fr: 'Commencez par « Charger l\'exemple » pour voir comment tout s\'enchaîne, puis ajoutez vos propres ingrédients.', ar: 'ابدأ بـ«تحميل المثال» لترى كيف يرتبط كل شيء، ثم أضف مكوّناتك.' },
      { en: 'Only you can see your data.', fr: 'Vous seul voyez vos données.', ar: 'بياناتك لا يراها أحد غيرك.' },
      { en: 'If the page says "Coming soon", watch the preview and press "Pre-register now": you are notified the moment it opens.', fr: 'Si la page indique « Bientôt disponible », regardez l\'aperçu et appuyez sur « Je me pré-inscris » : vous êtes prévenu dès l\'ouverture.', ar: 'إذا ظهرت عبارة «قريباً»، شاهد العرض واضغط «سجّلني مسبقاً»: سيصلك إشعار لحظة الافتتاح.' },
    ],
    action: { to: '/business', label: { en: 'Open My Business', fr: 'Ouvrir Mon activité', ar: 'فتح مشروعي' } },
    pages: ['/business'],
    keys: 'business entreprise projet cost coût cout prix price pricing devis quote quotation client customer stock ingredients ingrédients planning shopping courses preregister pré-inscription bientôt soon مشروعي قريبا تسجيل مسبق المشروع التكلفة الثمن الربح الزبون عرض السعر المكونات السلعة machrou3 taklfa rb7',
  },

  /* ───────── Boutique ───────── */
  {
    id: 'boutique-order',
    cat: 'boutique',
    title: { en: 'How do I order from the boutique?', fr: 'Comment commander dans la boutique ?', ar: 'كيف أطلب من المتجر؟' },
    steps: [
      { en: 'Add products to your basket and send the order with your name, phone and address.', fr: 'Ajoutez les produits au panier et envoyez la commande avec votre nom, téléphone et adresse.', ar: 'أضف المنتجات إلى السلة وأرسل الطلب مع اسمك وهاتفك وعنوانك.' },
      { en: 'The brand calls you to confirm. Delivery takes 1 to 5 working days, and you pay cash on delivery.', fr: 'La marque vous appelle pour confirmer. La livraison prend 1 à 5 jours ouvrés, et vous payez à la livraison.', ar: 'تتصل بك العلامة التجارية للتأكيد. يستغرق التوصيل من 1 إلى 5 أيام عمل، وتدفع عند الاستلام.' },
    ],
    action: { to: '/boutique', label: { en: 'Open the boutique', fr: 'Ouvrir la boutique', ar: 'فتح المتجر' } },
    pages: ['/boutique'],
    keys: 'boutique shop order commande commander basket panier delivery livraison cash payer à la livraison المتجر البوتيك نطلب الطلب السلة التوصيل الدفع عند الاستلام lboutique ncommandi livraison',
  },

  /* ───────── App ───────── */
  {
    id: 'install-app',
    cat: 'app',
    title: { en: 'Can I install the academy as an app?', fr: "Puis-je installer l'académie comme une application ?", ar: 'هل يمكنني تثبيت الأكاديمية كتطبيق؟' },
    steps: [
      { en: 'Yes. Open the Install page and follow the steps for your phone: the academy gets its own icon on your home screen.', fr: 'Oui. Ouvrez la page Installer et suivez les étapes pour votre téléphone : l\'académie aura sa propre icône sur l\'écran d\'accueil.', ar: 'نعم. افتح صفحة التثبيت واتبع الخطوات الخاصة بهاتفك: ستظهر أيقونة الأكاديمية على شاشتك الرئيسية.' },
      { en: 'Turn on notifications when asked, to be told when a live starts or a new course comes out.', fr: 'Activez les notifications quand c\'est proposé, pour être prévenu quand un live commence ou qu\'un nouveau cours sort.', ar: 'فعّل الإشعارات عندما يُطلب منك ذلك، لتعرف متى يبدأ البث أو تصدر دورة جديدة.' },
    ],
    action: { to: '/install', label: { en: 'Install the app', fr: "Installer l'application", ar: 'تثبيت التطبيق' } },
    keys: 'app application install installer icon icône home screen notification notifications téléphone phone تطبيق نثبت الأبليكاسيون الإشعارات النوتيفيكاسيون application tatbi9',
  },
  {
    id: 'contact',
    cat: 'app',
    title: { en: 'How do I contact the team?', fr: "Comment contacter l'équipe ?", ar: 'كيف أتواصل مع الفريق؟' },
    steps: [
      { en: 'Open a support ticket from your account: choose a subject, describe the problem, and the team answers you in the same ticket.', fr: 'Ouvrez un ticket d\'assistance depuis votre compte : choisissez un sujet, décrivez le problème, et l\'équipe vous répond dans le même ticket.', ar: 'افتح تذكرة دعم من حسابك: اختر الموضوع، واشرح المشكلة، وسيجيبك الفريق داخل نفس التذكرة.' },
      { en: 'You will find all your tickets and their answers in Support tickets.', fr: 'Vous retrouvez tous vos tickets et leurs réponses dans Tickets d\'assistance.', ar: 'تجد كل تذاكرك وأجوبتها في «تذاكر الدعم».' },
      { en: 'No account yet? Use the form on the Contact page.', fr: 'Pas encore de compte ? Utilisez le formulaire de la page Contact.', ar: 'ليس لديك حساب بعد؟ استعمل الاستمارة في صفحة التواصل.' },
    ],
    keys: 'contact contacter support help aide ticket tickets réclamation reclamation team équipe phone téléphone numero numéro تواصل الدعم تذكرة تيكي شكاية نتواصل مساعدة 3awn mosa3ada contact',
  },
];
