# 3D watch configurator

A mechanical watch that runs in the browser and shows your time.
Scroll to take it apart, slow its ticking down, then design your own and send it to someone as a link.

**[Open the watch](https://mmhfs-hub.github.io/3d-watch-configurator/)**

[![The watch runs, comes apart, shows its wheels and changes its colours](docs/preview.webp)](https://mmhfs-hub.github.io/3d-watch-configurator/)

> Demo project. Lamha is an invented brand, and you can't buy this watch.

## What you can do with it

- See every wheel turn at the speed it has in a real watch, set to your own time
- Take the watch apart by scrolling, down to the hairspring
- Slow time down 100 times and watch the escapement tick, with sound if you like
- Drag the watch around: the winding weight at the back falls and swings
- Pick the case, dial, hours and strap, and put a name on the dial in any language
- Send your watch as a link, or save it as a picture

| Three of 225 designs                                                 | Taken apart                                                       | On a phone                              |
| -------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------- |
| ![A blue, a copper and an ivory watch with names](docs/designs.webp) | ![All layers of the watch, one behind the other](docs/apart.webp) | ![The page on a phone](docs/phone.webp) |

## What makes it hard

**There is no 3D model from a shop and no 3D program behind it.** Every part is an outline in Python that a few functions turn into a solid part: 29 parts with real teeth, screws, rubies and stitches. The browser loads all of it as one file of 1 MB. See [`model/`](model).

**Nothing is animated by hand.** One function takes the time and returns the angle of every wheel, through the real numbers of teeth. If one number were wrong, the hands would show the wrong time. See [`watch/movement.ts`](watch/movement.ts).

**The teeth really meet.** A check moves the outlines of all wheels against each other and measures the space between them. No tooth goes through another. How far the escape wheel turns on every tick is found in the same way. See [`model/check.py`](model/check.py) and [`model/escapement.py`](model/escapement.py).

**The metal is calculated, not painted.** The brushed dial, the stripes on the bridges, the small circles on the plate and the grain of the leather are worked out for every pixel. There are no textures to download, and the metal stays sharp however close you go. See [`watch/finishes.ts`](watch/finishes.ts).

## Run it on your computer

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command         | What it does                                                            |
| --------------- | ----------------------------------------------------------------------- |
| `npm test`      | Runs the 31 tests                                                       |
| `npm run lint`  | Checks the code style                                                   |
| `npm run build` | Writes the finished site to `out/`                                      |
| `npm run model` | Builds the watch again (first: `pip install -r model/requirements.txt`) |

## How it is built

Next.js 16, React 19, TypeScript, Tailwind CSS and three.js. No animation library.

```
app/          the page and its colours
components/   text, part names, controls and the designer
lib/          all choices of a visitor, and the link that holds them
model/        Python: outlines, wheels, case, strap and the check of the teeth
watch/        three.js: movement, metal, light, camera and the scroll story
tests/        tests for the movement, the story and the link
```

On a MacBook it runs at 120 pictures a second in full sharpness (measured in December 2026). On slow devices the picture gets fewer pixels until it runs smoothly. Visitors who ask their device for less motion get still scenes, and browsers without 3D show a picture.

## For your own product

A shoe, a lamp, a sofa or a machine works the same way: your product in 3D, a story while people scroll, and a designer that knows your colours, prices and rules. What you need is a 3D file of the product, or drawings to build one from. It can go into a WooCommerce or Next.js shop.

**Muhammad Hammad**, full stack developer: [Fiverr](https://www.fiverr.com/hammadwebexpert) · [CodesKitchen](https://codeskitchen.com) · [more projects](https://github.com/MMHFS-Hub)

## License

[MIT](LICENSE). Use the code as you like. The two fonts in `model/fonts` have their own license, the SIL Open Font License.
