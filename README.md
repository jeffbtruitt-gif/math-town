# Math Town

A 3D browser game where kids solve equations to earn coins, then buy and upgrade cars, and build their house.

**Play:** https://jeffbtruitt-gif.github.io/math-town/

## How it plays

- Drive around town (WASD or arrow keys, Space to drift, Shift for nitro).
- Park on a glowing circle and press **E** to go in.
  - **Math Bank**: mostly equations, which pay the most.
  - **Quiz Kiosks**: word problems, multiplication, division with remainders, fractions, area and perimeter, and making change.
  - **Car Dealership**: 5 cars, plus engine, tires, nitro and paint upgrades.
  - **Home**: upgrade from a tent to a mansion; add-ons and garage stalls.
- Want to race? Drive through the START gate downtown and tap "Want to race?" (or press R). Races never start by themselves; tap ✖ Quit race or press R to stop.
- Go fishing at the 🎣 rings (end of the Math Pier, and by the forest lake): pay for bait (worm 5 coins, shiny lure 10), and when a fish bites, answer a math question to reel it in. Bigger fish pay more; watch for rare golden fish (and old boots).
- Upgrade your car with Armor at the dealership (Bumpers, Steel plates, Tank armor) so crashes do 25%, 50% or 70% less damage. Each car has its own armor.
- Quick Fix: pull into a red 🔧 QUICK FIX garage (7 of them just off the road around the edge of town, shown on the minimap) and your car is fixed instantly. It costs 50% more than the Repair shop but there is no waiting; the price depends on the damage and the car.
- Grab gold coins on the roads. The minimap is in the bottom-right corner.
- Look for animals: deer and foxes in the pine forest, bunnies, squirrels and butterflies in the parks, a duck family on the forest lake, sea turtles and crabs on the beach, dolphins out at sea, and birds and geese flying overhead. They run away from cars, so they never get hit.
- Find the hidden bird bam: a mahjong tile with a bird on it is tucked between the trees in the pine forest. Get a math question right to win 20 coins; five minutes later it hides somewhere new.
- Stuck against something? Hold the gas for 3 seconds and the game moves you back a bit.
- **Crashes damage your car.** A damaged car gets slower and smokes, and at 0% condition it breaks down and can only crawl. Fix it in the dealership's **Repair Shop**: it costs coins and takes real time (up to 2 minutes), and you drive a loaner meanwhile. If you're stuck, Menu → **Call a tow truck**.

## Math

Equations follow the Hands-On Equations progression. A pawn is x and a number cube is a number:

| Level | Skill | Example |
| --- | --- | --- |
| 1 | Pictures | ♟♟ 3 = 7 |
| 2 | Pawns on both sides | 3x = x + 4 |
| 3 | Combining like terms | x + 2 + 2x = x + 10 |
| 4 | Bigger numbers | x + 2x + 14 = 5x + 2 |
| 5 | Subtracting pawns | 5x − 3x + x + 8 = 2x + 1 + x + x |
| 6 | Parentheses | 2(3x + 1) = x + 22 |

- Every problem is generated fresh, and every answer is a whole number.
- The next level unlocks after 8 of the last 10 are right.
- Bigger cars, upgrades and houses need higher equation levels.
- Grown-up stats (Home → Grown-up stats) show accuracy by skill.

## Saving

Each family has a **family code**, entered once per computer. You can also open `https://jeffbtruitt-gif.github.io/math-town/?family=YOUR-CODE`.

- Each kid picks their own profile.
- Progress saves to Supabase (`mt_profiles`) through `mt_*` functions that require the family code, with a local copy as backup.
- "Play on this computer only" skips the cloud entirely.

## Code

No build step. Three.js loads from a CDN, and the site is served by GitHub Pages.

- `js/math/generator.js`: problem generator, answer checking, adaptive levels (`node test/math.test.mjs` runs 120k generated problems)
- `js/math/scale.js`: the interactive Equation Scale
- `js/world.js`, `js/car.js`, `js/house.js`: town, driving physics, houses
- `js/ui.js`: stations, dealership, home, stats
- `js/data.js`: prices, unlock levels, payouts and repair costs (tune these after playtesting)
- `js/traffic.js`: cars driving around town
- `js/animals.js`: all the animals and birds
- `js/quickfix.js`: Quick Fix repair garages (spots and pricing)
- `js/fishing.js`: fishing spots, bait and the fish (sizes and coin values)
- `js/boat.js`: the car-ferry speedboat (hull, motors) and its physics
- `js/models.js` + `models/cars/`: optional real 3D car models (for example from Sketchfab). See `models/cars/README.md`.
- `docs/PLAN.md`: the game plan
