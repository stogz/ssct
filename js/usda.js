// The USDA food list: about 12,800 everyday foods from USDA FoodData Central (public domain), searched on
// the device. data/usda-foods.json is built by scripts/build-usda.mjs and only downloaded the first time
// you search; after that it works offline. Everything but loadUsda() is pure, for tests.
import { FOOD_EMOJIS } from './food-emojis.js';

// "Strawberries" → "strawberry", "tomatoes" → "tomato", "eggs" → "egg"; leaves "glass" and "hummus" alone.
export function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}
// A name or a search as words to match: lower case, no punctuation, singular.
export const searchWords = (s) => s.toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').filter(Boolean).map(stem);
const words = searchWords;

// Rows are [name, source, servingGrams, kcal, protein, carbs, fat, fiber, sugar, sodium, portions] per 100 g.
// The index keeps each name's words, its head (the first part, "Rice" in "Rice, white, cooked", which says
// what the food is) and its second part. After a category word the food comes second: "Fish, salmon, …".
const CATEGORIES = new Set(['fish', 'cheese', 'beverage', 'cereal', 'cereals ready-to-eat', 'snack', 'candy', 'candies', 'soup', 'sauce', 'oil', 'game meat']);
export function buildIndex(rows) {
  return rows.map((row) => {
    const parts = row[0].split(',').map(words);
    const category = parts.length > 1 && CATEGORIES.has(parts[0].join(' '));
    const head = category ? [...parts[0], ...parts[1]] : parts[0] || [];
    return { row, all: parts.flat(), head, noun: category ? parts[1][0] : head[0], second: category ? parts[2] || [] : parts[1] || [] };
  });
}

// Everyday versions of foods with many variants, first when they match.
const STAPLES = new Set([
  'Bread, white', 'Bread, whole wheat', 'Coffee, brewed', 'Fish, salmon, baked or broiled', 'Fish, tuna, canned',
  'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw', 'Rice, white, cooked, no added fat',
  'Rice, brown, cooked, no added fat', 'Yogurt, Greek, nonfat milk, plain', 'Yogurt, Greek, whole milk, plain',
  'Cheese, cottage, creamed, large or small curd', 'Egg, whole, boiled or poached', 'Pasta, cooked', 'Oatmeal',
]);

// Odd forms that shouldn't come first unless asked for.
const UNLESS_ASKED = [
  [/alaska native/i, 8], [/\bflour\b/i, 6], [/\bdehydrated\b|\bpowder\b|\bdry mix\b/i, 3],
  [/\bfrozen\b|\bcanned\b/i, 1.5], [/\bfrom concentrate\b|\bconcentrate\b/i, 1],
];

// Every word you type must start a word of the name. Ranked by how well the name matches: whole words over
// parts, words in its first part, what the food is (its first word), then shorter, plainer names.
export function searchIndex(index, query, limit = 30) {
  const qw = words(query);
  if (!qw.length) return [];
  const found = [];
  for (const item of index) {
    let score = 0;
    let ok = true;
    for (const [i, w] of qw.entries()) {
      const exact = item.all.indexOf(w);
      const pos = exact >= 0 ? exact : item.all.findIndex((t) => t.startsWith(w));
      if (pos < 0) { ok = false; break; }
      score += exact >= 0 ? 10 : 6;
      if (item.head.some((t) => t.startsWith(w))) score += i === 0 ? 12 : 6;
      score -= pos * 0.4;
    }
    if (!ok) continue;
    score -= item.all.length * 0.9;
    if (qw.some((w) => item.noun?.startsWith(w))) score += 10;
    score -= Math.max(0, item.head.length - qw.length) * 2;
    // "white rice" is "Rice, white, …" in USDA names
    const last = qw[qw.length - 1];
    if (qw.length > 1 && item.noun?.startsWith(last) && qw.slice(0, -1).every((w) => item.second.some((t) => t.startsWith(w)))) score += 9;
    if (item.all.includes('raw') || item.all.includes('cooked')) score += 2;
    if (item.all.includes('plain')) score += 2;
    if (item.row[1] === 1) score += 1.5; // the survey's "as eaten" names are the everyday ones
    if (STAPLES.has(item.row[0])) score += 8;
    for (const [re, penalty] of UNLESS_ASKED) if (re.test(item.row[0]) && !re.test(query)) score -= penalty;
    found.push([score, item.row]);
  }
  return found.sort((a, b) => b[0] - a[0] || a[1][0].length - b[1][0].length).slice(0, limit).map(([, row]) => row);
}

// A food emoji for a USDA name, when one fits: "Carrots, baby, raw" → 🥕. Two-word names first
// ("sweet potato" 🍠, "peanut butter" 🥜), then one word.
const EMOJI_PHRASES = new Map([
  ...FOOD_EMOJIS.filter(([, name]) => name.includes(' ')).map(([emoji, name]) => [name.split(' ').map(stem).join(' '), emoji]),
  ['peanut butter', '🥜'], ['ice cream', '🍨'], ['french fry', '🍟'], ['big mac', '🍔'], ['hot dog', '🌭'],
  ['frozen yogurt', '🍦'], ['corn dog', '🌭'], ['potato chip', '🥔'],
]);
const EMOJI_WORDS = new Map([
  ...FOOD_EMOJIS.filter(([, name]) => !name.includes(' ')).map(([emoji, name]) => [stem(name), emoji]),
  ['beef', '🥩'], ['steak', '🥩'], ['pork', '🍖'], ['ham', '🍖'], ['lamb', '🍖'], ['turkey', '🍗'], ['chicken', '🍗'],
  ['salmon', '🐟'], ['tuna', '🐟'], ['cod', '🐟'], ['tilapia', '🐟'], ['trout', '🐟'], ['fish', '🐟'], ['shrimp', '🦐'],
  ['rice', '🍚'], ['pasta', '🍝'], ['spaghetti', '🍝'], ['macaroni', '🍝'], ['noodle', '🍜'], ['ramen', '🍜'],
  ['cheese', '🧀'], ['yogurt', '🥛'], ['milk', '🥛'], ['oatmeal', '🥣'], ['oat', '🥣'], ['cereal', '🥣'], ['granola', '🥣'],
  ['bread', '🍞'], ['toast', '🍞'], ['tortilla', '🫓'], ['pita', '🫓'], ['bagel', '🥯'], ['pancake', '🥞'], ['waffle', '🧇'],
  ['egg', '🥚'], ['omelet', '🍳'], ['butter', '🧈'], ['peanut', '🥜'], ['almond', '🥜'], ['walnut', '🥜'], ['cashew', '🥜'],
  ['bean', '🫘'], ['lentil', '🫘'], ['chickpea', '🫘'], ['lettuce', '🥬'], ['spinach', '🥬'], ['kale', '🥬'], ['cabbage', '🥬'],
  ['pepper', '🫑'], ['potato', '🥔'], ['fries', '🍟'], ['hamburger', '🍔'], ['cheeseburger', '🍔'], ['burger', '🍔'],
  ['juice', '🧃'], ['soda', '🥤'], ['cola', '🥤'], ['coffee', '☕'], ['latte', '☕'], ['tea', '🍵'], ['beer', '🍺'], ['wine', '🍷'],
  ['berry', '🍓'], ['blueberry', '🫐'], ['grape', '🍇'], ['raisin', '🍇'], ['lemon', '🍋'], ['lime', '🍋'], ['orange', '🍊'],
  ['cookie', '🍪'], ['brownie', '🍫'], ['muffin', '🧁'], ['ice', '🍨'], ['soup', '🍲'], ['chili', '🍲'], ['stew', '🍲'],
]);
export function guessEmoji(name) {
  const all = words(name).join(' ');
  for (const [phrase, emoji] of EMOJI_PHRASES) if (` ${all} `.includes(` ${phrase} `)) return emoji;
  const parts = name.split(',').map(words);
  const head = parts[0] || [];
  // what the food is: the first part's last word ("Chicken breast"), its first ("Carrots"), then the next part
  for (const w of [head[head.length - 1], head[0], ...(parts[1] || [])]) {
    if (w && EMOJI_WORDS.has(w)) return EMOJI_WORDS.get(w);
  }
  return '';
}

const r1 = (n) => Math.round(n * 10) / 10;

// A USDA row as a food the app can log or save: one serving is the label serving (or 100 g), and the
// USDA's household portions ("1 baby carrot" = 10 g) come along as extra units.
export function usdaFood(row) {
  const [name, , servingGrams, kcal, protein, carbs, fat, fiber, sugar, sodium, portions] = row;
  const grams = servingGrams || 100;
  const per = (v) => (v == null ? null : r1((v * grams) / 100));
  return {
    id: null,
    usda: true,
    name,
    emoji: guessEmoji(name),
    servingAmount: grams,
    servingUnit: 'g',
    servingAmount2: null,
    servingUnit2: null,
    calories: per(kcal),
    protein: per(protein),
    carbs: per(carbs),
    fat: per(fat),
    fiber: per(fiber),
    sugar: per(sugar),
    sodium: per(sodium),
    portions: portions.map(([portion, g]) => ({ name: portion, grams: g })),
    defaultAmount: grams,
    defaultUnit: 'g',
  };
}

let loading = null;
// Downloads and indexes the list once. A failed download (offline before the first use) tries again next time.
export function loadUsda() {
  if (!loading) {
    loading = fetch(new URL('../data/usda-foods.json', import.meta.url))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => buildIndex(data.foods));
    loading.catch(() => { loading = null; });
  }
  return loading;
}
