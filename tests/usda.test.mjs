import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex, searchIndex, usdaFood, guessEmoji, stem } from '../js/usda.js';
import { compatibleUnits, nutritionFor } from '../js/units.js';

const data = JSON.parse(readFileSync(new URL('../data/usda-foods.json', import.meta.url), 'utf8'));
const index = buildIndex(data.foods);
const top = (q) => searchIndex(index, q, 1)[0]?.[0];

test('the USDA list: everyday foods, no baby food, values per 100 g', () => {
  assert.ok(data.foods.length > 12000 && data.foods.length < 14000, `${data.foods.length} foods`);
  assert.equal(data.foods.filter((f) => /^babyfood|baby toddler|infant formula/i.test(f[0])).length, 0);
  assert.equal(data.foods.filter((f) => /\bNFS\b|\bNS as to\b|Includes foods for/.test(f[0])).length, 0); // tidied names
  const carrots = data.foods.find((f) => f[0] === 'Carrots, baby, raw');
  assert.deepEqual(carrots.slice(2, 10), [85, 38, 0.8, 9.1, 0.1, 2.7, 4.8, 63]);
  assert.ok(data.foods.every((f) => f[3] >= 0 && f[3] <= 902 && f[4] >= 0 && f[5] >= 0 && f[6] >= 0), 'sane values');
});

test('search puts the everyday food first', () => {
  const expected = {
    'baby carrot': 'Carrots, baby, raw',
    'baby carrots': 'Carrots, baby, raw',
    carrot: 'Carrots, raw',
    banana: 'Banana, raw',
    apple: 'Apple, raw',
    'chicken breast': 'Chicken breast, baked, broiled, or roasted, skin not eaten, from raw',
    'white rice': 'Rice, white, cooked, no added fat',
    'brown rice': 'Rice, brown, cooked, no added fat',
    salmon: 'Fish, salmon, baked or broiled',
    tuna: 'Fish, tuna, canned',
    broccoli: 'Broccoli, raw',
    almonds: 'Almonds',
    avocado: 'Avocado, raw',
    'peanut butter': 'Peanut butter',
    bread: 'Bread, white',
    coffee: 'Coffee, brewed',
    'ground beef': 'Beef, ground, raw',
    strawberries: 'Strawberries, raw',
    'olive oil': 'Olive oil',
    cheddar: 'Cheese, Cheddar',
    pasta: 'Pasta, cooked',
    milk: 'Milk',
    oatmeal: 'Oatmeal',
    'sweet potato': 'Sweet potato',
    shrimp: 'Shrimp',
    butter: 'Butter',
    bagel: 'Bagel',
  };
  const wrong = Object.entries(expected).filter(([q, name]) => top(q) !== name).map(([q, name]) => `"${q}": got "${top(q)}", wanted "${name}"`);
  assert.deepEqual(wrong, []);
  assert.ok(searchIndex(index, 'greek yogurt', 2).every((r) => /^Yogurt, Greek, .*plain/.test(r[0])));
  assert.deepEqual(searchIndex(index, 'zzzz'), []);
  assert.deepEqual(searchIndex(index, ' '), []);
});

test('a USDA row as a food: label serving, portions as units, an emoji', () => {
  const carrots = usdaFood(data.foods.find((f) => f[0] === 'Carrots, baby, raw'));
  assert.equal(carrots.servingAmount, 85);
  assert.equal(carrots.servingUnit, 'g');
  assert.equal(carrots.calories, 32.3); // 38 kcal per 100 g
  assert.equal(carrots.emoji, '🥕');
  assert.ok(compatibleUnits(carrots).includes('portion:medium'));
  assert.equal(nutritionFor(carrots, 100, 'g').calories, 38);
  // no label serving: 100 g
  const raw = usdaFood(data.foods.find((f) => f[0] === 'Carrots, raw'));
  assert.equal(raw.servingAmount, 100);
  assert.equal(nutritionFor(raw, 3, 'portion:baby carrot').calories, Math.round(44 * 0.3));
  assert.equal(guessEmoji('Sweet potato, baked'), '🍠');
  assert.equal(guessEmoji('Peanut butter'), '🥜');
  assert.equal(guessEmoji('Apple, raw'), '🍎');
  assert.equal(guessEmoji('Quinoa, cooked'), '');
  assert.equal(stem('strawberries'), 'strawberry');
  assert.equal(stem('tomatoes'), 'tomato');
  assert.equal(stem('hummus'), 'hummus');
});
