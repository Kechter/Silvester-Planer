import { ShoppingCategory } from '../models/planner.models';

export const SHOPPING_CATEGORY_ORDER: ShoppingCategory[] = [
  'produce_veg',
  'produce_fruit',
  'bakery',
  'meat_fish',
  'cheese_dairy',
  'pantry',
  'frozen',
  'snacks',
  'drinks',
  'household',
  'other'
];

export const SHOPPING_CATEGORY_META: Record<ShoppingCategory, { label: string; icon: string }> = {
  produce_veg: { label: 'Gemüse', icon: '🥦' },
  produce_fruit: { label: 'Obst', icon: '🍎' },
  bakery: { label: 'Brot & Backwaren', icon: '🥖' },
  meat_fish: { label: 'Fleisch & Fisch', icon: '🥩' },
  cheese_dairy: { label: 'Käse & Milchprodukte', icon: '🧀' },
  pantry: { label: 'Vorrat & Konserven', icon: '🍝' },
  frozen: { label: 'Tiefkühl', icon: '❄️' },
  snacks: { label: 'Snacks & Süßes', icon: '🥨' },
  drinks: { label: 'Getränke & Alkohol', icon: '🥤' },
  household: { label: 'Haushalt & Drogerie', icon: '🧻' },
  other: { label: 'Sonstiges', icon: '📦' }
};

interface CategoryRule {
  category: ShoppingCategory;
  substrings?: string[];
  words?: string[];
}

/**
 * High-priority compound and disambiguating rules evaluated before general keywords
 * so compound words (e.g. "Apfelsaft", "Erdnussbutter", "Leberkäse", "Kräuterbutter")
 * are never misclassified by shorter substrings.
 */
const COMPOUND_RULES: CategoryRule[] = [
  {
    category: 'drinks',
    substrings: [
      'apfelsaft',
      'orangensaft',
      'traubensaft',
      'zitronensaft',
      'limettensaft',
      'tomatensaft',
      'ananassaft',
      'multivitaminsaft',
      'apfelschorle',
      'apfelwein',
      'glühwein',
      'rotwein',
      'weißwein',
      'weisswein',
      'roséwein',
      'rosewein',
      'portwein',
      'schaumwein',
      'eistee',
      'kräutertee',
      'früchtetee',
      'pfefferminztee',
      'kamillentee',
      'grüntee',
      'schwarztee',
      'eierlikör',
      'ginger ale',
      'ginger beer',
      'kaffeebohnen',
      'alkoholfreies bier'
    ]
  },
  {
    category: 'frozen',
    substrings: [
      'eiswürfel',
      'crushed ice',
      'tiefkühl',
      'tk-',
      'fischstäbchen',
      'eiscreme',
      'speiseeis',
      'ben & jerry',
      'ben&jerry',
      'kartoffelpuffer',
      'rahmspinat'
    ],
    words: ['tk']
  },
  {
    category: 'pantry',
    substrings: [
      'erdnussbutter',
      'kakaobutter',
      'mandelbutter',
      'tomatenmark',
      'tomatensoße',
      'tomatensauce',
      'passierte tomaten',
      'dosentomaten',
      'getrocknete tomaten',
      'olivenöl',
      'sonnenblumenöl',
      'rapsöl',
      'sesamöl',
      'leinöl',
      'kokosöl',
      'speiseöl',
      'bratöl',
      'kokosmilch',
      'gemüsebrühe',
      'hühnerbrühe',
      'rinderbrühe',
      'kräutersalz',
      'knoblauchpulver',
      'knoblauchgranulat',
      'zwiebelpulver',
      'röstzwiebeln',
      'chilipulver',
      'chilisoße',
      'chilisauce',
      'paprikapulver',
      'kartoffelbrei',
      'kartoffelpüree',
      'apfelmus',
      'dosenmais',
      'dosenerbsen',
      'dosenbohnen',
      'kidneybohnen',
      'kichererbsen'
    ]
  },
  {
    category: 'snacks',
    substrings: [
      'tortillachips',
      'kartoffelchips',
      'paprikachips',
      'salzstangen',
      'salzbrezeln',
      'gummibärchen',
      'weingummi',
      'erdnüsse',
      'studentenfutter',
      'schokocreme'
    ]
  },
  {
    category: 'meat_fish',
    substrings: [
      'leberkäse',
      'fleischkäse',
      'hackfleisch',
      'rinderhack',
      'schweinehack',
      'putenhack',
      'schweineschnitzel',
      'hähnchenbrust',
      'putenbrust',
      'lachsfilet',
      'currywurst',
      'bratwurst',
      'bockwurst'
    ]
  },
  {
    category: 'cheese_dairy',
    substrings: [
      'kräuterbutter',
      'raclettekäse',
      'raclette-käse',
      'frischkäse',
      'schafskäse',
      'ziegenkäse',
      'hirtenkäse',
      'hafermilch',
      'mandelmilch',
      'sojamilch',
      'buttermilch',
      'schlagsahne',
      'crème fraîche',
      'creme fraiche'
    ]
  },
  {
    category: 'bakery',
    substrings: [
      'knäckebrot',
      'burgerbrötchen',
      'hotdogbrötchen',
      'fladenbrot',
      'knoblauchbaguette',
      'kräuterbaguette',
      'zwiebelbrot',
      'knoblauchbrot',
      'apfelkuchen',
      'zitronenkuchen'
    ]
  },
  {
    category: 'household',
    substrings: [
      'spülmaschinentabs',
      'geschirrspültabs',
      'küchenrolle',
      'toilettenpapier',
      'pappbecher',
      'pappteller',
      'taschentücher',
      'teelichter',
      'streichhölzer',
      'frischhaltefolie',
      'alufolie',
      'backpapier',
      'müllbeutel',
      'müllsack',
      'müllsäcke',
      'handcreme',
      'sonnencreme'
    ]
  },
  {
    category: 'produce_veg',
    substrings: [
      'eisbergsalat',
      'feldsalat',
      'süßkartoffel',
      'rote bete',
      'blumenkohl',
      'rotkohl',
      'weißkohl',
      'weisskohl',
      'rosenkohl',
      'grünkohl',
      'spitzkohl',
      'chinakohl'
    ]
  },
  {
    category: 'produce_fruit',
    substrings: [
      'wassermelone',
      'weintraube',
      'erdbeere',
      'himbeere',
      'blaubeere',
      'heidelbeere',
      'brombeere',
      'johannisbeere',
      'granatapfel'
    ]
  }
];

/**
 * General category rules evaluated after compound rules.
 * Short or ambiguous keywords use whole-word matching (`words`) so substrings like
 * "Reis" (vs "Preis"), "Wein" (vs "Schwein"), "Kohl" (vs "Alkohol"), "Ei" (vs "Eis")
 * never falsely trigger.
 */
const GENERAL_RULES: CategoryRule[] = [
  {
    category: 'drinks',
    substrings: [
      'kaffee',
      'kakao',
      'sekt',
      'prosecco',
      'champagner',
      'radler',
      'vodka',
      'wodka',
      'aperol',
      'cola',
      'fanta',
      'sprite',
      'spezi',
      'wasser',
      'sprudel',
      'tonic',
      'red bull',
      'energy',
      'cider',
      'schnaps',
      'likör',
      'limonade',
      'schorle'
    ],
    words: ['saft', 'limo', 'tee', 'gin', 'rum', 'wein', 'bier', 'pils']
  },
  {
    category: 'frozen',
    substrings: ['pommes', 'pizza', 'kroketten'],
    words: ['eis']
  },
  {
    category: 'pantry',
    substrings: [
      'pesto',
      'ketchup',
      'mayonnaise',
      'mayo',
      'senf',
      'sojasoße',
      'sojasauce',
      'nudeln',
      'pasta',
      'spaghetti',
      'penne',
      'fusilli',
      'tagliatelle',
      'mehl',
      'zucker',
      'pfeffer',
      'gewürz',
      'essig',
      'soße',
      'sauce',
      'marmelade',
      'konfitüre',
      'honig',
      'nutella',
      'müsli',
      'haferflocken',
      'cornflakes',
      'linsen',
      'brühe',
      'suppe',
      'backpulver',
      'natron',
      'hefe',
      'paniermehl',
      'konserve'
    ],
    words: ['öl', 'reis', 'salz', 'dose', 'dosen']
  },
  {
    category: 'snacks',
    substrings: [
      'chips',
      'nachos',
      'flips',
      'popcorn',
      'cracker',
      'schokolade',
      'schoko',
      'haribo',
      'kekse',
      'cookies',
      'nüsse',
      'cashew',
      'pistazien',
      'mandeln',
      'walnüsse',
      'haselnüsse',
      'guacamole',
      'salsa',
      'hummus',
      'knabber',
      'süßigkeiten',
      'bonbon',
      'pralinen',
      'riegel',
      'fruchtgummi',
      'lakritz'
    ],
    words: ['dip', 'dips']
  },
  {
    category: 'meat_fish',
    substrings: [
      'fleisch',
      'hähnchen',
      'hühnchen',
      'huhn',
      'pute',
      'rind',
      'schwein',
      'steak',
      'schnitzel',
      'wurst',
      'würstchen',
      'salami',
      'schinken',
      'speck',
      'bacon',
      'wiener',
      'gyros',
      'mett',
      'geflügel',
      'ente',
      'lamm',
      'lachs',
      'fisch',
      'thunfisch',
      'garnelen',
      'shrimps',
      'forelle',
      'matjes',
      'hering',
      'kabanossi',
      'chorizo',
      'aufschnitt'
    ],
    words: ['hack', 'ham']
  },
  {
    category: 'cheese_dairy',
    substrings: [
      'käse',
      'gouda',
      'emmentaler',
      'mozzarella',
      'parmesan',
      'feta',
      'cheddar',
      'raclette',
      'brie',
      'camembert',
      'schmand',
      'sahne',
      'milch',
      'butter',
      'margarine',
      'joghurt',
      'quark',
      'skyr',
      'mascarpone',
      'ricotta',
      'halloumi',
      'tzatziki',
      'ayran',
      'kefir'
    ],
    words: ['ei', 'eier', 'bio-eier', 'freilandeier']
  },
  {
    category: 'bakery',
    substrings: [
      'brötchen',
      'baguette',
      'toast',
      'ciabatta',
      'croissant',
      'brezel',
      'laugen',
      'tortilla',
      'pita',
      'semmel',
      'kuchen',
      'gebäck',
      'muffin',
      'donut',
      'hefezopf',
      'zwieback',
      'brot'
    ],
    words: ['wrap', 'wraps', 'buns', 'bun']
  },
  {
    category: 'household',
    substrings: [
      'klopapier',
      'zewa',
      'servietten',
      'spülmittel',
      'spüli',
      'schwamm',
      'schwämme',
      'putzmittel',
      'seife',
      'shampoo',
      'duschgel',
      'zahnpasta',
      'zahnbürste',
      'duftkerze',
      'duftkerzen',
      'feuerzeug',
      'becher',
      'besteck',
      'strohhalme',
      'waschmittel',
      'pflaster'
    ],
    words: ['tabs', 'tempo', 'deo', 'creme', 'kerze', 'kerzen']
  },
  {
    category: 'produce_veg',
    substrings: [
      'tomate',
      'gurke',
      'paprika',
      'zwiebel',
      'knoblauch',
      'kartoffel',
      'karotte',
      'möhre',
      'salat',
      'rucola',
      'pilz',
      'champignon',
      'brokkoli',
      'zucchini',
      'aubergine',
      'lauch',
      'porree',
      'spinat',
      'avocado',
      'sellerie',
      'ingwer',
      'kräuter',
      'basilikum',
      'petersilie',
      'schnittlauch',
      'koriander',
      'rosmarin',
      'thymian',
      'chili',
      'peperoni',
      'jalapeno',
      'radieschen',
      'kohlrabi',
      'fenchel',
      'spargel',
      'kürbis',
      'bohne',
      'erbse',
      'oliven',
      'gemüse'
    ],
    words: ['mais', 'kohl']
  },
  {
    category: 'produce_fruit',
    substrings: [
      'apfel',
      'äpfel',
      'banane',
      'birne',
      'orange',
      'mandarine',
      'clementine',
      'zitrone',
      'limette',
      'traube',
      'beere',
      'mango',
      'ananas',
      'kiwi',
      'melone',
      'pfirsich',
      'nektarine',
      'kirsche',
      'pflaume',
      'zwetschge',
      'grapefruit',
      'maracuja',
      'feige',
      'dattel'
    ],
    words: ['obst']
  }
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWholeWord(text: string, word: string): boolean {
  // Custom Unicode-safe boundary check so umlauts (ä, ö, ü, ß) act as word letters.
  const pattern = new RegExp(`(?:^|[^a-z0-9äöüßéèêàá])${escapeRegex(word)}(?:$|[^a-z0-9äöüßéèêàá])`);
  return pattern.test(text);
}

function matchesRule(normalized: string, rule: CategoryRule): boolean {
  if (rule.substrings?.some((kw) => normalized.includes(kw))) {
    return true;
  }
  if (rule.words?.some((word) => hasWholeWord(normalized, word))) {
    return true;
  }
  return false;
}

/**
 * Automatically determines the German supermarket aisle/category for a product title.
 */
export function detectShoppingCategory(title: string): ShoppingCategory {
  const normalized = title.toLowerCase().trim();
  if (!normalized) {
    return 'other';
  }

  for (const rule of COMPOUND_RULES) {
    if (matchesRule(normalized, rule)) {
      return rule.category;
    }
  }

  for (const rule of GENERAL_RULES) {
    if (matchesRule(normalized, rule)) {
      return rule.category;
    }
  }

  return 'other';
}
