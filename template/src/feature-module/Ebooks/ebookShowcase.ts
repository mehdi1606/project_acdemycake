/**
 * Marketing content for each ebook's detail page: photos, recipe list and
 * highlights. Taken from the Saralöwe ebook landing pages.
 *
 * Keyed by ebook slug. A book with no entry here still gets the plain detail
 * page (cover, description, buy box), so adding a new ebook never breaks.
 * Images live in /public/assets/img/ebooks/<slug>/.
 */

export type ShowcaseLang = 'en' | 'fr' | 'ar';

export interface ShowcaseRecipe {
  title: string;
  points: string[];
}

export interface ShowcaseText {
  tagline: string;
  intro: string;
  highlight: string;
  bullets: string[];
  aboutTitle: string;
  about: string;
  cards: { icon: string; title: string; text: string }[];
  recipesIntro: string;
  recipes: ShowcaseRecipe[];
  features: { icon: string; title: string; text: string }[];
  editionNote: string;
}

export interface EbookShowcase {
  /** Gallery photos of the recipes in the book. */
  gallery: string[];
  /** Photos of what students made with the book. */
  creations: string[];
  /** Optional looping mockup video for the hero. */
  video?: string;
  text: Record<ShowcaseLang, ShowcaseText>;
}

const img = (slug: string, names: string[]) => names.map(n => `/assets/img/ebooks/${slug}/${n}`);
const range = (n: number) => Array.from({ length: n }, (_, i) => `${String(i + 1).padStart(2, '0')}.webp`);

// ── Cupcake Evolution Vol. 1 ────────────────────────────────────────────────

const CUPCAKE = 'cupcake-evolution-vol-1';

const cupcake: EbookShowcase = {
  gallery: img(CUPCAKE, range(27)),
  creations: img(CUPCAKE, [1, 2, 3, 4, 5].map(n => `creations/${n}.webp`)),
  video: `/assets/img/ebooks/${CUPCAKE}/mockup.mp4`,
  text: {
    en: {
      tagline: 'Saralöwe — Exclusive Collection',
      intro:
        'Welcome to a world where cupcakes are no longer just little cakes, but edible works of art. ' +
        'Discover 10 unique cupcake creations, each one crafted to surprise, inspire and delight. ' +
        'Beyond the classics, these recipes blend unexpected flavours, refined techniques and a touch of creativity that turns every bite into an experience.',
      highlight: 'Precise recipes tested by our students',
      bullets: [
        'Recipes crafted for cupcake perfection',
        'Blending science and creativity',
        '10 exclusive and innovative creations',
      ],
      aboutTitle: 'A revolutionary guide',
      about:
        'Each recipe is the result of years of refinement to reach the perfect balance between flavour, texture and presentation.',
      cards: [
        { icon: 'isax-tick-circle', title: 'Tested recipes', text: 'Every recipe has been carefully tested to ensure perfect results.' },
        { icon: 'isax-star-1', title: 'Unique flavours', text: 'Innovative flavour combinations that will impress every guest.' },
        { icon: 'isax-award', title: 'Perfect aesthetics', text: 'Visually stunning creations with flawless structure and style.' },
        { icon: 'isax-magic-star', title: 'Essential guide', text: 'For anyone who wants cupcakes that leave a lasting impression.' },
      ],
      recipesIntro: 'A curated portfolio of unique cupcake recipes — each with layered flavours and elegant finishing touches.',
      recipes: [
        { title: 'Strawberry & Rosemary', points: ['Cake: soft vanilla cupcake infused with rosemary & honey', 'Insert: lightly blended strawberry compote, rosemary-scented', 'Frosting: mascarpone & honey-rosemary whipped cream'] },
        { title: 'Pear & Blue Cheese', points: ['Cake: vanilla cupcake with warm honey & pear pieces', 'Insert: honey & blue-cheese cream', 'Frosting: cream cheese frosting with honey & walnuts'] },
        { title: 'Blueberry & Kumquat', points: ['Cake: vanilla cupcake with kumquat zest & juice', 'Insert: kumquat & blueberry compote', 'Frosting: cream cheese frosting with candied kumquat zest'] },
        { title: 'Milk Chocolate & Black Sesame', points: ['Cake: milk-chocolate cupcake with black sesame paste', 'Insert: black sesame praline', 'Frosting: mascarpone & milk chocolate cream with sesame paste'] },
        { title: 'Sweet Potato & Chai Spices', points: ['Cake: spiced cupcake with sweet potato purée and chai spices', 'Insert: spiced caramel', 'Frosting: cream cheese & spiced honey frosting'] },
        { title: 'Rose & Freeze-Dried Raspberry', points: ['Cake: rose-scented cupcake', 'Insert: raspberry & rose jelly', 'Frosting: mascarpone & rose whipped cream'] },
        { title: 'Pecan Caramel & Banana', points: ['Cake: banana cupcake with chopped pecans', 'Insert: salted caramel', 'Frosting: cream cheese frosting blended with salted caramel'] },
        { title: 'Candied Lemon & Ginger', points: ['Cake: light lemon cupcake with fresh grated ginger', 'Insert: lemon curd infused with ginger', 'Frosting: mascarpone & lemon whipped frosting'] },
        { title: 'Matcha & Star Anise', points: ['Cake: matcha cupcake with star anise', 'Insert: caramelised white-chocolate filling', 'Frosting: mascarpone & white chocolate frosting'] },
        { title: 'Saffron & Almond', points: ['Cake: almond cupcake with saffron-infused milk', 'Insert: almond & saffron cream', 'Frosting: mascarpone with saffron-infused honey'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'Rare & exceptional flavours', text: 'Refined creations with rare flavour combinations that stand out from the ordinary.' },
        { icon: 'isax-cup', title: 'Perfectly light textures', text: 'Incredibly light textures, perfectly balanced.' },
        { icon: 'isax-magic-star', title: 'Less sweet recipes', text: 'Less sugar, still delicious.' },
        { icon: 'isax-tree', title: 'Natural ingredients', text: 'All ingredients are 100% natural.' },
        { icon: 'isax-cake', title: 'Perfect for cake design', text: 'Stable creams and ganaches suitable for every decoration.' },
        { icon: 'isax-people', title: 'Accessible to everyone', text: 'For professionals and beginners alike.' },
        { icon: 'isax-verify', title: 'Tested and verified', text: 'Already tested and verified by our students.' },
        { icon: 'isax-category', title: 'Varied portfolio', text: '10 different flavours for a unique, diverse portfolio.' },
      ],
      editionNote: 'English edition',
    },
    fr: {
      tagline: 'Saralöwe — Collection exclusive',
      intro:
        'Bienvenue dans un univers où le cupcake n’est plus un simple petit gâteau, mais une véritable œuvre d’art à croquer. ' +
        'Découvrez 10 créations uniques, chacune pensée pour surprendre, inspirer et émerveiller. ' +
        'Loin des classiques, ces recettes marient saveurs inattendues, techniques raffinées et une touche de créativité qui fait de chaque bouchée une expérience.',
      highlight: 'Des recettes précises, testées par nos élèves',
      bullets: [
        'Des recettes pensées pour des cupcakes parfaits',
        'L’alliance de la science et de la créativité',
        '10 créations exclusives et innovantes',
      ],
      aboutTitle: 'Un guide révolutionnaire',
      about:
        'Chaque recette est le fruit d’années de mise au point pour atteindre l’équilibre parfait entre goût, texture et présentation.',
      cards: [
        { icon: 'isax-tick-circle', title: 'Recettes testées', text: 'Chaque recette a été soigneusement testée pour un résultat parfait.' },
        { icon: 'isax-star-1', title: 'Saveurs uniques', text: 'Des associations de saveurs inédites qui séduiront tous vos invités.' },
        { icon: 'isax-award', title: 'Esthétique parfaite', text: 'Des créations spectaculaires, à la structure et au style impeccables.' },
        { icon: 'isax-magic-star', title: 'Le guide essentiel', text: 'Pour toutes celles qui veulent des cupcakes qui marquent les esprits.' },
      ],
      recipesIntro: 'Une sélection de recettes de cupcakes uniques, chacune avec ses saveurs en couches et ses finitions élégantes.',
      recipes: [
        { title: 'Fraise & romarin', points: ['Gâteau : cupcake vanille moelleux infusé au romarin et au miel', 'Insert : compotée de fraises légèrement mixée, parfumée au romarin', 'Crème : chantilly mascarpone miel-romarin'] },
        { title: 'Poire & bleu', points: ['Gâteau : cupcake vanille au miel tiède et aux morceaux de poire', 'Insert : crème miel et fromage bleu', 'Crème : frosting cream cheese au miel et aux noix'] },
        { title: 'Myrtille & kumquat', points: ['Gâteau : cupcake vanille au zeste et au jus de kumquat', 'Insert : compotée kumquat-myrtille', 'Crème : frosting cream cheese aux zestes de kumquat confits'] },
        { title: 'Chocolat au lait & sésame noir', points: ['Gâteau : cupcake chocolat au lait à la pâte de sésame noir', 'Insert : praliné sésame noir', 'Crème : crème mascarpone chocolat au lait et pâte de sésame'] },
        { title: 'Patate douce & épices chai', points: ['Gâteau : cupcake épicé à la purée de patate douce et aux épices chai', 'Insert : caramel épicé', 'Crème : frosting cream cheese au miel épicé'] },
        { title: 'Rose & framboise lyophilisée', points: ['Gâteau : cupcake parfumé à la rose', 'Insert : gelée framboise-rose', 'Crème : chantilly mascarpone à la rose'] },
        { title: 'Caramel pécan & banane', points: ['Gâteau : cupcake banane aux noix de pécan concassées', 'Insert : caramel au beurre salé', 'Crème : frosting cream cheese au caramel au beurre salé'] },
        { title: 'Citron confit & gingembre', points: ['Gâteau : cupcake léger au citron et au gingembre frais râpé', 'Insert : lemon curd infusé au gingembre', 'Crème : chantilly mascarpone au citron'] },
        { title: 'Matcha & badiane', points: ['Gâteau : cupcake matcha à la badiane', 'Insert : cœur chocolat blanc caramélisé', 'Crème : frosting mascarpone et chocolat blanc'] },
        { title: 'Safran & amande', points: ['Gâteau : cupcake amande au lait infusé au safran', 'Insert : crème amande-safran', 'Crème : mascarpone au miel infusé au safran'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'Saveurs rares et d’exception', text: 'Des créations raffinées aux associations de saveurs rares, loin de l’ordinaire.' },
        { icon: 'isax-cup', title: 'Textures d’une légèreté parfaite', text: 'Des textures incroyablement légères, parfaitement équilibrées.' },
        { icon: 'isax-magic-star', title: 'Recettes moins sucrées', text: 'Moins de sucre, toujours aussi gourmand.' },
        { icon: 'isax-tree', title: 'Ingrédients naturels', text: 'Des ingrédients 100% naturels.' },
        { icon: 'isax-cake', title: 'Idéal pour le cake design', text: 'Des crèmes et ganaches stables, adaptées à toutes les décorations.' },
        { icon: 'isax-people', title: 'Accessible à toutes', text: 'Pour les professionnelles comme pour les débutantes.' },
        { icon: 'isax-verify', title: 'Testé et validé', text: 'Déjà testé et validé par nos élèves.' },
        { icon: 'isax-category', title: 'Une carte variée', text: '10 saveurs différentes pour une carte unique et diversifiée.' },
      ],
      editionNote: 'Édition anglaise',
    },
    ar: {
      tagline: 'سارالوف — مجموعة حصرية',
      intro:
        'مرحباً بكم في عالم لم يعد فيه الكب كيك مجرد كعكة صغيرة، بل تحفة فنية تؤكل. ' +
        'اكتشفوا 10 إبداعات فريدة من الكب كيك، صُممت كل واحدة منها لتُفاجئ وتُلهم وتُبهج. ' +
        'بعيداً عن الوصفات الكلاسيكية، تمزج هذه الوصفات بين نكهات غير متوقعة وتقنيات راقية ولمسة إبداع تجعل من كل قضمة تجربة.',
      highlight: 'وصفات دقيقة جرّبها طلابنا',
      bullets: [
        'وصفات مصممة للوصول إلى كب كيك مثالي',
        'مزيج بين العلم والإبداع',
        '10 إبداعات حصرية ومبتكرة',
      ],
      aboutTitle: 'دليل ثوري',
      about: 'كل وصفة هي ثمرة سنوات من التطوير للوصول إلى التوازن المثالي بين النكهة والقوام والتقديم.',
      cards: [
        { icon: 'isax-tick-circle', title: 'وصفات مُجرّبة', text: 'كل وصفة جُرّبت بعناية لضمان نتائج مثالية.' },
        { icon: 'isax-star-1', title: 'نكهات فريدة', text: 'تركيبات نكهات مبتكرة تُبهر كل ضيوفكم.' },
        { icon: 'isax-award', title: 'جمالية مثالية', text: 'إبداعات مذهلة بصرياً ببنية وأناقة لا تشوبهما شائبة.' },
        { icon: 'isax-magic-star', title: 'دليل أساسي', text: 'لكل من يريد كب كيك يترك انطباعاً لا يُنسى.' },
      ],
      recipesIntro: 'مجموعة مختارة من وصفات الكب كيك الفريدة، لكل منها طبقات من النكهات ولمسات نهائية أنيقة.',
      recipes: [
        { title: 'الفراولة وإكليل الجبل', points: ['الكيك: كب كيك فانيليا طري بنكهة إكليل الجبل والعسل', 'الحشوة: كومبوت فراولة بنكهة إكليل الجبل', 'الكريمة: ماسكاربوني وكريمة مخفوقة بالعسل وإكليل الجبل'] },
        { title: 'الإجاص والجبن الأزرق', points: ['الكيك: كب كيك فانيليا بالعسل وقطع الإجاص', 'الحشوة: كريمة العسل والجبن الأزرق', 'الكريمة: كريمة الجبن بالعسل والجوز'] },
        { title: 'التوت الأزرق والكمكوات', points: ['الكيك: كب كيك فانيليا ببرش وعصير الكمكوات', 'الحشوة: كومبوت الكمكوات والتوت الأزرق', 'الكريمة: كريمة الجبن مع برش الكمكوات المسكّر'] },
        { title: 'شوكولاتة الحليب والسمسم الأسود', points: ['الكيك: كب كيك شوكولاتة الحليب بمعجون السمسم الأسود', 'الحشوة: برالين السمسم الأسود', 'الكريمة: ماسكاربوني وشوكولاتة الحليب بمعجون السمسم'] },
        { title: 'البطاطا الحلوة وتوابل الشاي', points: ['الكيك: كب كيك متبّل بهريس البطاطا الحلوة وتوابل الشاي', 'الحشوة: كراميل بالتوابل', 'الكريمة: كريمة الجبن والعسل المتبّل'] },
        { title: 'الورد والتوت المجفف', points: ['الكيك: كب كيك بنكهة الورد', 'الحشوة: جيلي التوت والورد', 'الكريمة: ماسكاربوني وكريمة مخفوقة بالورد'] },
        { title: 'كراميل البيكان والموز', points: ['الكيك: كب كيك الموز بالبيكان المفروم', 'الحشوة: كراميل مملّح', 'الكريمة: كريمة الجبن بالكراميل المملّح'] },
        { title: 'الليمون المسكّر والزنجبيل', points: ['الكيك: كب كيك ليمون خفيف بالزنجبيل الطازج', 'الحشوة: كريمة الليمون بالزنجبيل', 'الكريمة: ماسكاربوني وكريمة الليمون المخفوقة'] },
        { title: 'الماتشا واليانسون النجمي', points: ['الكيك: كب كيك الماتشا باليانسون النجمي', 'الحشوة: حشوة الشوكولاتة البيضاء المكرملة', 'الكريمة: ماسكاربوني والشوكولاتة البيضاء'] },
        { title: 'الزعفران واللوز', points: ['الكيك: كب كيك اللوز بالحليب المنقوع بالزعفران', 'الحشوة: كريمة اللوز والزعفران', 'الكريمة: ماسكاربوني بالعسل المنقوع بالزعفران'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'نكهات نادرة واستثنائية', text: 'إبداعات راقية بتركيبات نكهات نادرة تخرج عن المألوف.' },
        { icon: 'isax-cup', title: 'قوام خفيف ومثالي', text: 'قوام خفيف بشكل مذهل ومتوازن تماماً.' },
        { icon: 'isax-magic-star', title: 'وصفات أقل سكراً', text: 'سكر أقل، ومذاق لذيذ دائماً.' },
        { icon: 'isax-tree', title: 'مكونات طبيعية', text: 'جميع المكونات طبيعية 100%.' },
        { icon: 'isax-cake', title: 'مثالية لتصميم الكيك', text: 'كريمات وغاناش ثابتة تناسب كل أنواع التزيين.' },
        { icon: 'isax-people', title: 'في متناول الجميع', text: 'للمحترفين والمبتدئين على حد سواء.' },
        { icon: 'isax-verify', title: 'مُجرّبة ومُعتمدة', text: 'جرّبها واعتمدها طلابنا بالفعل.' },
        { icon: 'isax-category', title: 'تشكيلة متنوعة', text: '10 نكهات مختلفة لتشكيلة فريدة ومتنوعة.' },
      ],
      editionNote: 'النسخة الإنجليزية',
    },
  },
};

// ── Alchemy in Layers Vol. 1 ────────────────────────────────────────────────

const ALCHEMY = 'alchemy-in-layers-vol-1';

const alchemy: EbookShowcase = {
  gallery: img(ALCHEMY, range(11)),
  creations: img(ALCHEMY, [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `creations/${n}.webp`)),
  text: {
    en: {
      tagline: 'Saralöwe — Exclusive Collection',
      intro:
        'Alchemy in Layers is a journey into the heart of cake design: 10 exclusive recipes, designed in layers to guarantee flavour, elegance and stability. ' +
        'Each base, insert and cream has been carefully crafted to elevate your creations and give you perfect mastery between art and technique.',
      highlight: 'Precise recipes tested by our students',
      bullets: [
        'Recipes designed for cake design',
        'A combination of science and creativity',
        '10 exclusive and innovative creations',
      ],
      aboutTitle: 'A revolutionary guide',
      about:
        'This book combines the ancestral art of alchemy with modern pastry techniques. Each recipe is the result of years of refinement to achieve the perfect balance between taste, texture and presentation.',
      cards: [
        { icon: 'isax-tick-circle', title: 'Tested recipes', text: 'Every recipe has been rigorously tested to guarantee perfect results.' },
        { icon: 'isax-star-1', title: 'Unique flavours', text: 'Innovative flavour combinations that will impress your guests.' },
        { icon: 'isax-award', title: 'Perfect aesthetics', text: 'Visually stunning creations that hold impeccably.' },
        { icon: 'isax-magic-star', title: 'Essential guide', text: 'For anyone who wants to create impressive cakes.' },
      ],
      recipesIntro: '10 layer-cake recipes — each with its base, insert, assembly cream and covering cream.',
      recipes: [
        { title: 'Pistachio & Red Fruits', points: ['Base: pistachio Molly cake', 'Insert: red fruit jelly', 'Assembly cream: pistachio whipped cream', 'Covering cream: structured pistachio whipped ganache'] },
        { title: 'Crunchy Praline Brownie', points: ['Base: dark chocolate fudgy brownie', 'Insert: crunchy praline gianduja', 'Assembly cream: praline-hazelnut whipped ganache', 'Covering: "hard" praline ganache, dark or milk chocolate'] },
        { title: 'Raspberry & Rose', points: ['Base: soft vanilla cake', 'Insert: fresh raspberry compote', 'Assembly cream: mascarpone & rose whipped cream', 'Covering cream: rose SMBC'] },
        { title: 'Dark Chocolate & Cherries', points: ['Base: intense dark chocolate cake', 'Insert: textured amarena cherry', 'Assembly cream: cocoa crémeux', 'Covering cream: structured dark chocolate whipped ganache'] },
        { title: 'Passion, Mango & Coconut', points: ['Base: exotic mango cake', 'Insert: mango-passion jelly', 'Assembly cream: coconut namelaka', 'Covering cream: coconut whipped ganache'] },
        { title: 'Almond, Vanilla & White Chocolate', points: ['Base: soft almond cake', 'Insert: white chocolate fondant (gelled ganache)', 'Assembly cream: vanilla diplomat cream', 'Covering cream: structured white chocolate & almond praline ganache'] },
        { title: 'Salted Butter Caramel & Hazelnut', points: ['Base: hazelnut & vanilla cake', 'Insert: salted butter caramel & caramelised hazelnuts', 'Assembly cream: caramel-hazelnut namelaka', 'Covering cream: milk chocolate whipped ganache, praline & gianduja'] },
        { title: 'Signature Honey Cake with Sweet Spices', points: ['Base: honey sponge cake', 'Insert: light honey & lemon soaking syrup (optional)', 'Assembly cream: ultra-stable vanilla-lemon whipped ganache'] },
        { title: 'Crunchy Dulcey & Fleur de Sel', points: ['Base: muscovado & Dulcey chocolate cake', 'Insert: dulce de leche crunchy & fleur de sel', 'Assembly cream: dulce de leche & mascarpone whipped cream', 'Covering: structured Dulcey ganache (SMBC substitute)'] },
        { title: 'Almond Paste, Orange & Milk Chocolate', points: ['Base: almond paste & orange zest cake', 'Insert 1: candied orange & honey fondant', 'Insert 2 (bonus): almond paste crémeux', 'Assembly cream: milk chocolate & mascarpone', 'Covering cream: structured milk chocolate ganache'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'Most requested flavours', text: 'The flavours most in demand, to meet your customers’ expectations.' },
        { icon: 'isax-cup', title: 'Light, perfect textures', text: 'Incredibly light textures with perfect balance.' },
        { icon: 'isax-magic-star', title: 'Less sweet recipes', text: 'Less sugar, still delicious.' },
        { icon: 'isax-tree', title: 'Natural ingredients', text: 'All ingredients are 100% natural.' },
        { icon: 'isax-cake', title: 'Perfect for cake design', text: 'Stable creams and ganaches, suitable for all decorations.' },
        { icon: 'isax-people', title: 'Accessible to everyone', text: 'For professionals and beginners alike.' },
        { icon: 'isax-verify', title: 'Tested and validated', text: 'Already tested and validated by our students.' },
        { icon: 'isax-category', title: 'Varied portfolio', text: '10 different flavours to combine for a varied, unique portfolio.' },
      ],
      editionNote: 'French edition',
    },
    fr: {
      tagline: 'Saralöwe — Collection exclusive',
      intro:
        'Alchemy in Layers est un voyage au cœur du cake design : 10 recettes exclusives, pensées en couches pour garantir goût, élégance et stabilité. ' +
        'Chaque base, chaque insert et chaque crème a été soigneusement élaboré pour sublimer vos créations et vous offrir une parfaite maîtrise, entre art et technique.',
      highlight: 'Des recettes précises, testées par nos élèves',
      bullets: [
        'Des recettes pensées pour le cake design',
        'L’alliance de la science et de la créativité',
        '10 créations exclusives et innovantes',
      ],
      aboutTitle: 'Un guide révolutionnaire',
      about:
        'Ce livre allie l’art ancestral de l’alchimie aux techniques de la pâtisserie moderne. Chaque recette est le fruit d’années de mise au point pour atteindre l’équilibre parfait entre goût, texture et présentation.',
      cards: [
        { icon: 'isax-tick-circle', title: 'Recettes testées', text: 'Chaque recette a été rigoureusement testée pour garantir un résultat parfait.' },
        { icon: 'isax-star-1', title: 'Saveurs uniques', text: 'Des associations de saveurs inédites qui séduiront vos invités.' },
        { icon: 'isax-award', title: 'Esthétique parfaite', text: 'Des créations spectaculaires, d’une tenue irréprochable.' },
        { icon: 'isax-magic-star', title: 'Le guide essentiel', text: 'Pour toutes celles qui veulent réaliser des gâteaux impressionnants.' },
      ],
      recipesIntro: '10 recettes de layer cakes, chacune avec sa base, son insert, sa crème de montage et sa crème de couverture.',
      recipes: [
        { title: 'Pistache & fruits rouges', points: ['Base : Molly cake pistache', 'Insert : gelée de fruits rouges', 'Crème de montage : chantilly pistache', 'Crème de couverture : ganache montée pistache structurée'] },
        { title: 'Brownie praliné croustillant', points: ['Base : brownie fondant au chocolat noir', 'Insert : gianduja praliné croustillant', 'Crème de montage : ganache montée praliné-noisette', 'Couverture : ganache praliné « dure », chocolat noir ou au lait'] },
        { title: 'Framboise & rose', points: ['Base : gâteau vanille moelleux', 'Insert : compotée de framboises fraîches', 'Crème de montage : chantilly mascarpone à la rose', 'Crème de couverture : crème au beurre meringue suisse à la rose (SMBC)'] },
        { title: 'Chocolat noir & cerises', points: ['Base : gâteau intense au chocolat noir', 'Insert : cerise amarena texturée', 'Crème de montage : crémeux cacao', 'Crème de couverture : ganache montée chocolat noir structurée'] },
        { title: 'Passion, mangue & coco', points: ['Base : gâteau exotique à la mangue', 'Insert : gelée mangue-passion', 'Crème de montage : namelaka coco', 'Crème de couverture : ganache montée coco'] },
        { title: 'Amande, vanille & chocolat blanc', points: ['Base : gâteau moelleux à l’amande', 'Insert : fondant chocolat blanc (ganache gélifiée)', 'Crème de montage : crème diplomate vanille', 'Crème de couverture : ganache structurée chocolat blanc et praliné amande'] },
        { title: 'Caramel beurre salé & noisette', points: ['Base : gâteau noisette-vanille', 'Insert : caramel au beurre salé et noisettes caramélisées', 'Crème de montage : namelaka caramel-noisette', 'Crème de couverture : ganache montée chocolat au lait, praliné et gianduja'] },
        { title: 'Honey cake signature aux épices douces', points: ['Base : génoise au miel', 'Insert : sirop d’imbibage léger miel-citron (facultatif)', 'Crème de montage : ganache montée vanille-citron ultra-stable'] },
        { title: 'Dulcey croustillant & fleur de sel', points: ['Base : gâteau au muscovado et chocolat Dulcey', 'Insert : croustillant dulce de leche et fleur de sel', 'Crème de montage : chantilly dulce de leche et mascarpone', 'Couverture : ganache Dulcey structurée (alternative à la SMBC)'] },
        { title: 'Pâte d’amande, orange & chocolat au lait', points: ['Base : gâteau pâte d’amande et zestes d’orange', 'Insert 1 : fondant orange confite et miel', 'Insert 2 (bonus) : crémeux pâte d’amande', 'Crème de montage : chocolat au lait et mascarpone', 'Crème de couverture : ganache chocolat au lait structurée'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'Les saveurs les plus demandées', text: 'Les saveurs les plus prisées, pour répondre aux attentes de vos clients.' },
        { icon: 'isax-cup', title: 'Textures légères et parfaites', text: 'Des textures incroyablement légères, parfaitement équilibrées.' },
        { icon: 'isax-magic-star', title: 'Recettes moins sucrées', text: 'Moins de sucre, toujours aussi gourmand.' },
        { icon: 'isax-tree', title: 'Ingrédients naturels', text: 'Des ingrédients 100% naturels.' },
        { icon: 'isax-cake', title: 'Idéal pour le cake design', text: 'Des crèmes et ganaches stables, adaptées à toutes les décorations.' },
        { icon: 'isax-people', title: 'Accessible à toutes', text: 'Pour les professionnelles comme pour les débutantes.' },
        { icon: 'isax-verify', title: 'Testé et validé', text: 'Déjà testé et validé par nos élèves.' },
        { icon: 'isax-category', title: 'Une carte variée', text: '10 saveurs différentes à combiner pour une carte unique et variée.' },
      ],
      editionNote: 'Édition française',
    },
    ar: {
      tagline: 'سارالوف — مجموعة حصرية',
      intro:
        '«سحر الطبقات» رحلة إلى قلب تصميم الكيك: 10 وصفات حصرية مصممة على شكل طبقات لضمان النكهة والأناقة والثبات. ' +
        'كل قاعدة وحشوة وكريمة صُممت بعناية لترتقي بإبداعاتكم وتمنحكم إتقاناً تاماً بين الفن والتقنية.',
      highlight: 'وصفات دقيقة جرّبها طلابنا',
      bullets: [
        'وصفات مصممة لتصميم الكيك',
        'مزيج بين العلم والإبداع',
        '10 إبداعات حصرية ومبتكرة',
      ],
      aboutTitle: 'دليل ثوري',
      about:
        'يجمع هذا الكتاب بين فن الخيمياء العريق وتقنيات الحلويات الحديثة. كل وصفة هي ثمرة سنوات من التطوير للوصول إلى التوازن المثالي بين المذاق والقوام والتقديم.',
      cards: [
        { icon: 'isax-tick-circle', title: 'وصفات مُجرّبة', text: 'كل وصفة جُرّبت بدقة لضمان نتائج مثالية.' },
        { icon: 'isax-star-1', title: 'نكهات فريدة', text: 'تركيبات نكهات مبتكرة ستُبهر ضيوفكم.' },
        { icon: 'isax-award', title: 'جمالية مثالية', text: 'إبداعات مذهلة بصرياً تحافظ على شكلها بإتقان.' },
        { icon: 'isax-magic-star', title: 'دليل أساسي', text: 'لكل من يريد صنع كعكات مبهرة.' },
      ],
      recipesIntro: '10 وصفات لكعكات الطبقات، لكل منها قاعدتها وحشوتها وكريمة التركيب وكريمة التغطية.',
      recipes: [
        { title: 'الفستق والفواكه الحمراء', points: ['القاعدة: كيك مولي بالفستق', 'الحشوة: جيلي الفواكه الحمراء', 'كريمة التركيب: كريمة مخفوقة بالفستق', 'كريمة التغطية: غاناش مخفوق بالفستق'] },
        { title: 'براوني البرالين المقرمش', points: ['القاعدة: براوني شوكولاتة داكنة', 'الحشوة: جياندوجا برالين مقرمشة', 'كريمة التركيب: غاناش مخفوق بالبرالين والبندق', 'التغطية: غاناش برالين بالشوكولاتة الداكنة أو بالحليب'] },
        { title: 'التوت والورد', points: ['القاعدة: كيك فانيليا طري', 'الحشوة: كومبوت التوت الطازج', 'كريمة التركيب: ماسكاربوني وكريمة الورد', 'كريمة التغطية: كريمة زبدة الورد (SMBC)'] },
        { title: 'الشوكولاتة الداكنة والكرز', points: ['القاعدة: كيك شوكولاتة داكنة مركّزة', 'الحشوة: كرز أمارينا', 'كريمة التركيب: كريمو الكاكاو', 'كريمة التغطية: غاناش مخفوق بالشوكولاتة الداكنة'] },
        { title: 'الباشن فروت والمانجو وجوز الهند', points: ['القاعدة: كيك المانجو', 'الحشوة: جيلي المانجو والباشن فروت', 'كريمة التركيب: ناميلاكا جوز الهند', 'كريمة التغطية: غاناش مخفوق بجوز الهند'] },
        { title: 'اللوز والفانيليا والشوكولاتة البيضاء', points: ['القاعدة: كيك اللوز الطري', 'الحشوة: فوندان الشوكولاتة البيضاء', 'كريمة التركيب: كريمة الديبلومات بالفانيليا', 'كريمة التغطية: غاناش الشوكولاتة البيضاء وبرالين اللوز'] },
        { title: 'كراميل الزبدة المملحة والبندق', points: ['القاعدة: كيك البندق والفانيليا', 'الحشوة: كراميل بالزبدة المملحة وبندق مكرمل', 'كريمة التركيب: ناميلاكا الكراميل والبندق', 'كريمة التغطية: غاناش مخفوق بشوكولاتة الحليب والبرالين والجياندوجا'] },
        { title: 'كيك العسل المميز بالتوابل', points: ['القاعدة: إسفنج العسل', 'الحشوة: شراب خفيف بالعسل والليمون (اختياري)', 'كريمة التركيب: غاناش مخفوق ثابت جداً بالفانيليا والليمون'] },
        { title: 'دولسي المقرمش وملح الفلور دو سيل', points: ['القاعدة: كيك سكر المسكوفادو وشوكولاتة دولسي', 'الحشوة: دولسي دي ليتشي مقرمش مع فلور دو سيل', 'كريمة التركيب: كريمة دولسي دي ليتشي والماسكاربوني', 'التغطية: غاناش دولسي (بديل SMBC)'] },
        { title: 'عجينة اللوز والبرتقال وشوكولاتة الحليب', points: ['القاعدة: كيك عجينة اللوز وبرش البرتقال', 'الحشوة 1: فوندان البرتقال المسكّر والعسل', 'الحشوة 2 (إضافية): كريمو عجينة اللوز', 'كريمة التركيب: شوكولاتة الحليب والماسكاربوني', 'كريمة التغطية: غاناش شوكولاتة الحليب'] },
      ],
      features: [
        { icon: 'isax-star-1', title: 'النكهات الأكثر طلباً', text: 'النكهات الأكثر رواجاً لتلبية توقعات زبائنكم.' },
        { icon: 'isax-cup', title: 'قوام خفيف ومثالي', text: 'قوام خفيف بشكل مذهل وتوازن مثالي.' },
        { icon: 'isax-magic-star', title: 'وصفات أقل سكراً', text: 'سكر أقل، ومذاق لذيذ دائماً.' },
        { icon: 'isax-tree', title: 'مكونات طبيعية', text: 'جميع المكونات طبيعية 100%.' },
        { icon: 'isax-cake', title: 'مثالية لتصميم الكيك', text: 'كريمات وغاناش ثابتة تناسب كل أنواع التزيين.' },
        { icon: 'isax-people', title: 'في متناول الجميع', text: 'للمحترفين والمبتدئين على حد سواء.' },
        { icon: 'isax-verify', title: 'مُجرّبة ومُعتمدة', text: 'جرّبها واعتمدها طلابنا بالفعل.' },
        { icon: 'isax-category', title: 'تشكيلة متنوعة', text: '10 نكهات مختلفة لتشكيلة متنوعة وفريدة.' },
      ],
      editionNote: 'النسخة الفرنسية',
    },
  },
};

const SHOWCASES: Record<string, EbookShowcase> = {
  [CUPCAKE]: cupcake,
  [ALCHEMY]: alchemy,
};

export const getShowcase = (slug?: string): EbookShowcase | undefined =>
  slug ? SHOWCASES[slug] : undefined;
