// Builds data/usda-foods.json: about 12,800 everyday foods from USDA FoodData Central (public domain),
// small enough to search on the phone. Run it again when the USDA publishes new data.
//
// 1. Download and unzip the JSON versions of these from https://fdc.nal.usda.gov/download-datasets:
//    - SR Legacy (the final release, 2018-04): generic foods, with household portions
//    - Survey (FNDDS) 2024-10-31: foods "as eaten", from fruit to fast food, with everyday portions
//    - Foundation Foods (latest): new lab measurements for basic foods
// 2. npm run usda -- <sr_legacy.json> <survey.json> <foundation.json>
//    (the SR Legacy file is about 200 MB of JSON, so that script gives Node more memory)
//
// Each food is stored per 100 g as
//   [name, source, servingGrams, kcal, protein, carbs, fat, fiber, sugar, sodium, portions]
// source: 0 SR Legacy/Foundation, 1 FNDDS. servingGrams: the label serving, or 0 for none.
// fiber/sugar/sodium are null when the USDA has no value. portions: [[name, grams], ...] for one of each.
import { readFileSync, writeFileSync } from 'node:fs';

const [srFile, surveyFile, foundationFile, outFile = new URL('../data/usda-foods.json', import.meta.url)] = process.argv.slice(2);
if (!foundationFile) {
  console.error('Usage: node scripts/build-usda.mjs <sr_legacy.json> <survey.json> <foundation.json> [out.json]');
  process.exit(1);
}
const load = (file) => {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  return data[Object.keys(data)[0]];
};

// Nutrient ids, best first: energy in kcal (Foundation foods give Atwater energy instead), carbohydrate by
// difference (or by summation), total fiber, total sugars, sodium.
const NUTRIENTS = {
  kcal: [1008, 2048, 2047], protein: [1003], carbs: [1005, 1050], fat: [1004],
  fiber: [1079, 2033], sugar: [2000, 1063], sodium: [1093],
};
const value = (food, ids) => {
  for (const id of ids) {
    const n = food.foodNutrients.find((x) => x.nutrient?.id === id && typeof x.amount === 'number');
    if (n) return n.amount;
  }
  return null;
};
const r0 = (v) => (v == null ? null : Math.round(v));
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);

// Plain names: drop the USDA's notes and survey shorthand.
function cleanName(name) {
  return name
    .replace(/\s*\(Includes foods for [^)]*\)/gi, '')
    .replace(/\bor NFS\b/g, 'or unspecified')
    .replace(/,\s*NFS\b/g, '').replace(/^NFS,\s*/, '').replace(/\s*\bNFS\b/g, '')
    .replace(/\bNS as to ([^,]+)/g, '$1 not specified')
    .replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ')
    .trim();
}

// Foods nobody tracking their own eating wants in the results.
const SKIP_CATEGORY = /^baby|formula|infant/i;
const skip = (f) => SKIP_CATEGORY.test(f.foodCategory?.description || '')
  || SKIP_CATEGORY.test(f.wweiaFoodCategory?.wweiaFoodCategoryDescription || '')
  || /as ingredient/i.test(f.description);

// "Bananas, raw" and "Banana, raw" are the same food.
const stem = (w) => {
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(oes|ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
};
const sameFood = (name) => name.toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').map(stem).join(' ');

// Household portions for one of each ("baby carrot" = 10 g, "cup, chopped" = 128 g), and the label serving.
function portionsOf(food) {
  const out = [];
  let serving = 0;
  for (const p of food.foodPortions || []) {
    let name;
    let grams = p.gramWeight;
    if (p.portionDescription) { // survey foods: "1 cup", "1/2 cup", "1 baby carrot", "Quantity not specified"
      const m = p.portionDescription.match(/^(\d+(?:\.\d+)?(?:\/\d+)?)\s+(.+)$/);
      if (!m || /not specified|guideline amount/i.test(p.portionDescription)) continue;
      const amount = m[1].includes('/') ? Number(m[1].split('/')[0]) / Number(m[1].split('/')[1]) : Number(m[1]);
      name = m[2];
      grams /= amount;
    } else { // SR Legacy and Foundation: an amount of a measure, with a description ("cup, chopped")
      const unit = p.measureUnit?.name && p.measureUnit.name !== 'undetermined' ? p.measureUnit.name : '';
      name = [unit, p.modifier].filter(Boolean).join(' ');
      grams /= p.amount || 1;
    }
    name = name.replace(/\s+/g, ' ').replace(/,?\s*yields$/i, ', cooked').trim();
    if (!(grams > 0) || !name) continue;
    if (/^(NLEA serving|RACC)$/i.test(name)) { // the nutrition-label serving
      if (!serving) serving = grams;
      continue;
    }
    if (/^(oz|g|grams?)$/i.test(name)) continue; // the app has these already
    if (out.some(([n]) => n.toLowerCase() === name.toLowerCase())) continue;
    out.push([name, r1(grams)]);
  }
  return { serving: r1(serving), portions: out.slice(0, 8) };
}

function row(food, source) {
  // Carbohydrate "by difference" can come out a hair below zero for meat: that's 0.
  const n = Object.fromEntries(Object.entries(NUTRIENTS).map(([k, ids]) => {
    const v = value(food, ids);
    return [k, v == null ? null : Math.max(0, v)];
  }));
  if ([n.kcal, n.protein, n.carbs, n.fat].some((v) => v == null)) return null; // incomplete
  const { serving, portions } = portionsOf(food);
  return [cleanName(food.description), source, serving, r0(n.kcal), r1(n.protein), r1(n.carbs), r1(n.fat),
    r1(n.fiber), r1(n.sugar), r0(n.sodium), portions];
}

const byName = new Map(); // exact USDA description → row
const bySame = new Map(); // sameFood(name) → row
const add = (food, source) => {
  if (skip(food)) return;
  const r = row(food, source);
  if (!r) return;
  const twin = byName.get(food.description) || bySame.get(sameFood(r[0]));
  if (twin) {
    // Foundation's newer measurements replace SR Legacy's for the same food; the survey's everyday name and
    // values replace a near-duplicate. Either way the portions are pooled.
    if (source === 0 && twin[1] === 1) return; // keep the survey version
    const pooled = [...r[10], ...twin[10].filter(([n]) => !r[10].some(([m]) => m.toLowerCase() === n.toLowerCase()))].slice(0, 8);
    const merged = [...r.slice(0, 10), pooled].map((v, i) => (i >= 2 && i <= 9 && (v == null || (i === 2 && !v)) ? twin[i] : v)); // fill gaps from the twin
    Object.assign(twin, merged);
    return;
  }
  byName.set(food.description, r);
  bySame.set(sameFood(r[0]), r);
};

for (const f of load(srFile)) add(f, 0);
for (const f of load(foundationFile)) add(f, 0);
for (const f of load(surveyFile)) add(f, 1);

const foods = [...new Set(byName.values())].sort((a, b) => a[0].localeCompare(b[0]));
const out = {
  v: 1,
  source: 'USDA FoodData Central: SR Legacy (2018-04), FNDDS (2024-10-31), Foundation Foods. Public domain (CC0 1.0).',
  foods,
};
writeFileSync(outFile, JSON.stringify(out));
console.log(`${foods.length} foods (${foods.filter((f) => f[1] === 1).length} from FNDDS), ${foods.filter((f) => f[10].length).length} with portions`);
