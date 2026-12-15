// Zastępcza miniatura produktu bez zdjęcia: emoji dobrane do nazwy + stały odcień tła (zamiast pustego szarego kwadratu).
import { html } from './dom.js';

// [wyrażenie na nazwę (małe litery), emoji, odcień HSL tła]
const RULES = [
  [/mleko|kefir|maślank|śmietan|serek|twaróg|twarog|jogurt|skyr|jogurty|margaryn|masło|maslo/, '🥛', 205],
  [/\bser\b|mozzarell|parmezan|gouda|feta|cheddar|camembert|oscypek/, '🧀', 45],
  [/jaj(ko|ka|a)\b|jajk|omlet/, '🥚', 40],
  [/banan/, '🍌', 52], [/jabł|jabl/, '🍎', 0], [/gruszk/, '🍐', 80], [/pomarańcz|pomarancz|mandarynk|cytryn|grejpfrut/, '🍊', 28],
  [/truskawk|malin|jagod|borówk|borowk|wiśni|wisni|czereśn|owoce leśne|porzeczk/, '🍓', 345], [/winogron/, '🍇', 285], [/arbuz/, '🍉', 350],
  [/brzoskwin|morel|nektaryn|śliwk|sliwk/, '🍑', 18], [/ananas/, '🍍', 50], [/mango|awokado|avocado/, '🥑', 100], [/kiwi/, '🥝', 95],
  [/pomidor|ketchup|passata|sos pomidor/, '🍅', 5], [/marchew/, '🥕', 28], [/ziemniak|frytki|puree|batat/, '🥔', 36], [/ogórek|ogorek|kiszon/, '🥒', 115],
  [/brokuł|brokul|szpinak|sałat|salat|kapust|jarmuż|jarmuz|rukola|cukini|papryk|cebul|czosnek|seler|burak|warzyw|kalafior|fasolk|groszek|kukurydz|szparag/, '🥦', 130],
  [/ryż|ryz|kasza|kuskus|quinoa|bulgur|płatki ryżowe/, '🍚', 38], [/makaron|spaghetti|penne|lasagne|noodle/, '🍝', 35],
  [/płatki|platki|musli|granola|owsian|owsiank/, '🥣', 33], [/chleb|bułk|bulk|pieczyw|tost|bagiet|rogal|croissant|wafel ryżowy|wafle|chrupk/, '🍞', 30],
  [/kurczak|indyk|drób|drob|pierś|piers|filet/, '🍗', 22], [/wołowin|wolowin|schab|wieprz|mięso|mieso|mielone|kotlet|stek|polędwic|poledwic|karkówk|karkowk/, '🥩', 355],
  [/szynk|kiełbas|kielbas|parówk|parowk|boczek|salami|kabanos|wędlin|wedlin|pasztet/, '🥓', 8],
  [/łosoś|losos|ryba|dorsz|tuńczyk|tunczyk|makrel|śledź|sledz|krewetk|sardynk|pstrąg|pstrag/, '🐟', 200],
  [/migdał|migdal|orzech|orzeszk|pistacj|nerkowc|laskowe|słonecznik|slonecznik|pestki|siemię|siemie|sezam|chia/, '🌰', 30],
  [/fasol|soczewic|ciecierzyc|hummus|tofu|soja|edamame/, '🫘', 75],
  [/czekolad|baton|ciastk|ciasto|wafel|batonik|krem orzech|nutella|cukierk|lody|deser|pączek|paczek|drożdżów|drozdzow|biszkopt|herbatnik|princessa/, '🍫', 20],
  [/miód|miod|dżem|dzem|konfitur|syrop/, '🍯', 42], [/cukier|słodzik|slodzik/, '🍬', 330],
  [/sok|napój|napoj|cola|woda|lemoniad|energetyk|izotonik|smoothie/, '🥤', 190], [/kawa|espresso|latte|cappuccino/, '☕', 25], [/herbat/, '🍵', 120],
  [/piwo|wino|wódk|wodk|whisky|alkohol|drink/, '🍺', 45],
  [/olej|oliw|smalec|tłuszcz|tluszcz/, '🫒', 70], [/sos|majonez|musztard|dressing|pesto|przypraw|sól|sol\b/, '🥫', 10],
  [/pizza/, '🍕', 10], [/burger|kebab|hot dog|hotdog|zapiekank/, '🍔', 25], [/zupa|rosół|rosol|barszcz|bulion|krupnik|żurek|zurek/, '🍲', 15],
  [/pierogi|knedle|naleśnik|nalesnik|placki|kluski/, '🥟', 38], [/sałatk|salatk|sushi/, '🥗', 120], [/chips|krakers|paluszki|popcorn|przekąsk|przekask/, '🥨', 35],
  [/białko|bialko|odżywk|odzywk|whey|proteinow|shake/, '💪', 265], [/dziecięc|dzieciec|kaszka|słoiczek/, '🍼', 170],
];

export function foodIcon(name = '') {
  const n = String(name).toLowerCase();
  for (const [re, emoji, hue] of RULES) if (re.test(n)) return { emoji, hue };
  // bez dopasowania: stały odcień z nazwy + talerz
  let h = 0;
  for (const c of n) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { emoji: '🍽️', hue: h };
}

/** Miniatura: zdjęcie, a gdy go brak (albo się nie załaduje) — kolorowa ikona. */
export function foodThumb(p) {
  if (p.imageUrl && p.imageUrl.startsWith('https://')) {
    return html`<img class="thumb" src="${p.imageUrl}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
  }
  return placeholder(p);
}

export function placeholder(p) {
  const { emoji, hue } = foodIcon(p.name);
  return html`<span class="thumb ph" style="--h:${hue}" aria-hidden="true">${emoji}</span>`;
}
