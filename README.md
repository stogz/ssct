# Stupidly Simple Calorie Tracker
by Sam Stogsdill.

A tiny calorie and macro tracker that runs in your phone's browser and can be installed to the home screen. No food database and no account needed: data is stored on your device, with optional backup and sync through your own Firebase project.

## What it does

- **Today**: the day's calories, protein, carbs and fat, with meters that fill up toward your daily goals (protein red, carbs purple, fat yellow), plus sodium, sugar and fiber (blue, orange, green) if you turn them on in Settings. Below that: the foods you logged and that day's weigh-in. The arrows step through days.
- **Streak**: top left on Today, a flame and the number of days in a row you've logged food. It lights up once today has food in it; until then it's grey, and the streak lives on until the day ends. The day's first food says so ("· 6-day streak!"). Tap the flame for a reminder.
- **History**: the calendar button at the top right of Today swaps the day for your history: each day's calories and macros, a bar split into protein, carbs and fat (as long as your calorie goal when you've set one), and that day's weigh-in. Tap a day to open it, or tap the calendar again to go back to the day you were on.
- **The + menu**: add a custom food, scan a nutrition label, log your weight, or pick a food. Searching shows your saved foods first, then matches from the **USDA food list** (see below).
- **Weight and body fat**: log your weight (lb or kg) and, if you know it, your body fat %. It's saved for the day you're viewing on Today. Logging the same day again replaces it; to change or delete a weigh-in, tap it on that day (History takes you to any day).
- **Goals**:
  - a chart of your weight (**WT**) or body fat (**BF%**): each reading plus their 7-day average (which smooths out day-to-day water weight), over your goal, 1 month, 3 months or everything. With a goal, the plan shows as a dashed line inside a shaded on-track range
  - **adjust your plan?**: after the first 2 weeks, when you're well ahead of or behind your plan (outside the on-track range) or the date has passed, it shows your actual pace over the last few weeks and offers one-tap new plans: a new date for the same goal, at your pace, or a new goal you'd reach by the same date. See [How the plan works](#how-the-plan-works)
  - **projections**: two boxes with where your plan has you in 7 days and in 30 days, each with the change from now and its on-track range, so after a weigh-in you can see where you need to be next week
  - a goal for either your **weight** or your **body fat %**: pick the goal and a date to get a weekly and daily guide, the pace you need from today to finish on time, and whether you're on track, ahead or behind. Setting one kind replaces the other
  - about you: sex, age, height, activity level and units, used to estimate the calories you burn in a day
  - daily nutrition: calories either **from my plan** (they follow your goal) or **set my own**, split into grams:
    - Balanced: 30% protein, 50% carbs, 20% fat
    - Custom: enter grams and get the calories (protein and carbs 4 kcal/g, fat 9 kcal/g)
  - sodium, sugar and fiber goals: worked out for you unless you type your own (leave a box blank to use the worked-out amount). Fiber is a goal of 14 g per 1,000 kcal and sugar a limit of 10% of calories, both from your plan's daily calories (your height, weight, age, sex and activity). Sodium is a limit of 2,300 mg, which health guidelines set by age (everyone 14 and older), not body size
- **My Foods**: your most-logged foods first (here and in the + menu), with the buttons and search pinned at the top. Tap **+** on a food to log it (to the day open on Today) without leaving the list; tap the food itself to edit it. Save foods with calories, protein, carbs, fat, sodium, sugar and fiber per serving, a food emoji icon (only food and drink emojis are allowed), and a **default portion** that's filled in each time you log the food. Search matches the food's name word by word ("baby carrots" finds "Carrots, baby, raw") or its icon ("apple" finds foods marked 🍎), then lists matches from the USDA food list: **+** logs one, and tapping it opens it as a new food to save.
- **Portion calculator**: log in servings or in any unit that fits the food:
  - weight: g, oz, lb, kg
  - volume: tsp, tbsp, fl oz, cup, pint, quart, gallon, ml, L
  - count: piece, slice, scoop, bar, can, bottle, packet, container

  Give a serving two measures (for example "2 tbsp = 32 g", as most labels print) to log it by both weight and volume.
- **USDA food list**: about 12,800 everyday foods, from fruit and vegetables to restaurant meals, with calories, protein, carbs, fat, fiber, sugar and sodium, from the USDA's [FoodData Central](https://fdc.nal.usda.gov). Type two or more letters in a search to see matches. A food opens at its label serving (or 100 g) in grams, and its household portions are units too, such as "baby carrot (10 g)" or "cup, chopped (128 g)". Tick **Save to My Foods** to keep it. The list (about 340 KB) downloads the first time you search and works offline after that; searching happens on your phone, so nothing you type is sent anywhere.
- **Custom foods**: add a one-off food, and optionally save it to My Foods.
- **Scan a nutrition label**: take a photo and the app reads the serving size (both measures), calories, protein, carbs, fat, sodium (or salt on EU labels), total sugars and fiber for you to check. The text is read on your phone (Tesseract.js); the photo is never uploaded.
- **Settings**: account and backup (see [Cloud backup and sync](#cloud-backup-and-sync-firebase)), which of sodium, sugar and fiber show on Today, appearance (Light by default, or Dark (true black) or Automatic, and a color: green by default, five other presets, or any custom color), and export/import of all your data as a JSON file. Appearance choices are saved per device.

## Custom colors

Pick a color in Settings > Appearance and the app works out the rest in [`js/colors.js`](js/colors.js): text on buttons is white, or a very dark shade of the color when white wouldn't read; links, icons and the active tab use a shade with at least 4.5:1 contrast on the page; the chart line gets at least 3:1; and dark mode gets its own lighter shade. So even a pale yellow stays readable.

## How the plan works

All of this lives in [`js/plan.js`](js/plan.js), with tests in `tests/plan.test.mjs`.

- **Current weight** is the average of your weigh-ins over the last 7 days, so one salty dinner doesn't look like a setback. **Current body fat** is averaged the same way (or is your latest reading, if none are that recent).
- **Calories you burn** = resting calories × activity level (1.2 sedentary up to 1.9 extra active). Resting calories use the Katch-McArdle formula when you've logged body fat in the last 30 days (it's based on lean mass), and Mifflin-St Jeor otherwise (sex, age, height and weight).
- **Your plan** runs from your 7-day average on the day you set the goal to the goal and its date. That starting point is worked out from your weigh-ins, the same way as your current average, so a new goal starts on track, and weigh-ins you add later for earlier days (or that sync from another device) move it too. "From today" is the pace still needed to finish on time, so if you fall behind or get ahead, the calories adjust.
- **Body fat goals** turn into a weight to aim for: what you'd weigh at the goal body fat if your lean mass (everything but fat) stays the same. The calories aim for that weight by the goal date, and update as new readings come in.
- **Daily calories** = calories burned ± about 7,700 kcal per kg (3,500 per lb) of change per week, spread over 7 days, at whatever pace your goal needs. They never go below 1,500 (men) or 1,200 (women) unless you burn less than that.
- **Adjust your plan?** appears when you're outside the on-track range (or past the date) after the plan's first 2 weeks, when early water-weight swings would mislead. Your pace is the straight line through your readings over the last 4 weeks of the plan. It offers a **new date** for the same goal at that pace (or at the plan's own pace, if you've stalled), and a **new goal** you'd reach by the same date. A lower goal than you have is only suggested down to a BMI of 18.5 (it needs your height), or 8% (men) or 15% (women) body fat. Either one starts a new plan from today, from where you are.
- **On track** means your weigh-ins over the last 7 days were, on average, within the on-track range of where the plan had you on each of those days: 1% of your weight either way (at least 0.5 kg), or 1 point of body fat. Each weigh-in is compared with the plan on its own day, so the 7-day average isn't judged against where the plan is today (on a fast plan it would always look a few days behind), and one heavy morning only moves you by its share of the week.

These are estimates, not medical advice.

## Run it

It's plain HTML/JS with no build step. Serve the folder over HTTP:

```bash
npm start
```

That runs `python3 -m http.server 8000`; open http://localhost:8000.

To use it on your phone, host it on any static host with HTTPS. On GitHub Pages: open the repo's **Settings → Pages**, deploy from the `main` branch's root folder, then open the URL on your phone and choose **Add to Home Screen**. Always open it from the home-screen icon.

## Cloud backup and sync (Firebase)

Optional. Without it, everything stays on the device. With it, you sign in with an email and password, and your foods, history and goals are backed up to your own Firebase project and kept in sync across your devices. The app still works offline; changes upload when you're back online.

### One-time setup (free)

1. In the [Firebase console](https://console.firebase.google.com/), create a project. Google Analytics isn't needed. New projects are on the free Spark plan.
2. **Authentication** → Get started → **Sign-in method** → **Email/Password** → turn it on → Save.
3. **Authentication** → **Settings** → **Authorized domains** → Add domain → the domain you host the app on (for GitHub Pages, `<your-username>.github.io`).
4. **Firestore Database** → Create database → Standard edition → pick a location near you → **Start in production mode** → Create.
5. In Firestore, open the **Rules** tab, replace everything with the contents of [`firestore.rules`](firestore.rules), and click **Publish**.
6. **Project settings** (gear icon) → **General** → **Your apps** → add a **Web** app (`</>`) → give it a nickname → Register app. Copy the `firebaseConfig` values it shows.
7. Paste them into [`js/firebase-config.js`](js/firebase-config.js) in place of `null`, and deploy.

Then open the app, go to **Settings → Account & backup** and tap **Create account**. Anything already on the device is added to your account. On your other devices, tap **Sign in**.

The config values aren't secret: they only identify the project, and every visitor's browser receives them. The security rules are what keep data private: each signed-in user can only read and write their own `users/<user id>/` data.

### How it works

- The app always reads and writes the device's own copy (IndexedDB), so it's fast and works offline.
- `js/sync.js` uploads changes and listens for changes made on your other devices.
- Every record remembers when it was last changed. If the same thing was changed on two devices, the newer change wins. Deleting leaves a marker, so deletes sync too.
- Signing out removes the device's copy (it's safe in your account). If something hasn't been backed up yet, the app warns you first.
- Usage is tiny: a few reads and writes per food you log, far inside the free limits.

### Testing sync

The Firebase emulators run sign-in and Firestore locally (they need Java 21 or newer). Install the dev tools once:

```bash
npm install
```

Run the automated sync test. It needs Playwright with Chromium and checks two devices on one account (foods, entries, weigh-ins, profile and goals), live updates, offline changes, security rules and sign-out:

```bash
npm run test:sync
```

Or try it by hand: start the emulators in one terminal,

```bash
npm run emulators
```

then serve the app in another and open http://localhost:8000/?emulator.

```bash
npm start
```

## Notes

- Without an account, data lives only in this browser on this device. The app asks the browser not to delete it when storage runs low, but clearing the site's data (or deleting the app) still erases it. Sign in, or export a backup now and then.
- The first label scan downloads the OCR engine (about 10 MB). After that it's cached, so scanning also works offline.
- Weight and volume can't be converted into each other without knowing how much a spoonful or cupful weighs. That's what a serving's second measure is for: a food entered as "2 tbsp = 32 g" can be logged in grams, ounces, spoons or cups. A food with only one measure can be logged in units of that kind, and always in servings.
- History stores a copy of each food's numbers, so editing or deleting a saved food doesn't change days you've already logged.

## The USDA food list

`data/usda-foods.json` holds about 12,800 foods from USDA FoodData Central, which is in the public domain ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). It combines:

- **FNDDS 2024** (Survey): foods as people eat them, with everyday portions ("1 baby carrot", "1 cup")
- **SR Legacy** (2018): the classic list of generic foods, with household measures
- **Foundation Foods** (latest): new lab measurements, which replace SR Legacy's numbers for the same foods

The build drops baby food and infant formula, recipe-only duplicates ("as ingredient"), and repeats ("Bananas, raw" and "Banana, raw" become one food, with both foods' portions). It also spells out the survey's shorthand ("NFS", "NS as to fat") and stores each food per 100 g with its label serving and up to 8 portions. To rebuild it with newer data, download the JSON versions of those three from [the USDA's download page](https://fdc.nal.usda.gov/download-datasets), unzip them, and run:

```bash
npm run usda -- <sr_legacy.json> <survey.json> <foundation.json>
```

Search ranking is tested on a list of everyday foods in `tests/usda.test.mjs`.

## Tests

```bash
npm test
```

Unit tests for unit conversions and portions, portion math, goal presets, the goal, advice and calorie math, the streak, USDA search ranking, accent color contrast, the food-emoji list and the nutrition-label parser (including common OCR mistakes, such as "8g" being read as "89"). For sync, see [Testing sync](#testing-sync).

## Files

```
index.html                  app markup
style.css                   styles (light + dark)
js/app.js                   UI
js/db.js                    this device's data (IndexedDB) + settings
js/sync.js                  cloud backup and sync (Firebase)
js/firebase-config.js       your Firebase project's config (null = sync off)
js/vendor/firebase.js       Firebase SDK, bundled by `npm run vendor` from scripts/firebase-entry.js
js/units.js                 unit conversion + portion math
js/goals.js                 daily nutrition presets + macro/calorie math
js/plan.js                  weight and body fat goals, advice, calories burned, calorie targets
js/streak.js                tracking streak
js/usda.js                  USDA food list: download, search, foods
data/usda-foods.json        the USDA food list, built by scripts/build-usda.mjs
js/colors.js                accent colors: contrast math and readable variants
js/food-emojis.js           the allowed food emoji icons
js/label-parser.js          OCR text → nutrition values
js/scanner.js               camera photo → OCR (Tesseract.js)
sw.js                       offline caching
icons/ui/                   interface icons (SVG)
firestore.rules             Firestore security rules
firebase.json               emulator settings
tests/                      unit tests; tests/e2e has the sync test
```

## Credits

Interface icons are based on [Streamline](https://www.streamlinehq.com)'s Core Solid set, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The star is Streamline's own SVG; the fire is Streamline's Core line icon, filled in to match; the others were redrawn as vectors from 48px PNGs.

Food data: [USDA FoodData Central](https://fdc.nal.usda.gov) (U.S. Department of Agriculture, Agricultural Research Service), public domain.

