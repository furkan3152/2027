// Kazağın desenleri ve örgü Noel Baba.
import { textWidth } from './knit.js';

const ZIG = ['#...#...', '.#.#.#.#', '..#...#.'];
const DOTS = ['#...', '....', '..#.'];
const STAR = [
  '.......#.......', '..##...#...##..', '..###.###.###..', '...###.#.###...', '....##.#.##....', '..#..#####..#..', '.###########.#.'.slice(0, 15),
  '#######.#######', '.#############.', '..#..#####..#..', '....##.#.##....', '...###.#.###...', '..###.###.###..', '..##...#...##..', '.......#.......',
];
const TREE = ['.....#.....', '....###....', '...#####...', '....###....', '...#####...', '..#######..', '...#####...', '..#######..', '.#########.', '..#######..', '.#########.', '###########', '.....o.....', '.....o.....', '.....o.....'];

export function yoke(k) {
  const phone = k.cols < 110;
  const snow = { '#': 'snow' };
  k.repeat(DOTS, 1, snow);
  k.rect(0, 5, k.cols, 1, 'pine');
  k.repeat(ZIG, 7, snow);
  let y = 13;
  if (phone) {
    k.center("SANTA'S", y, 'snow', 1);
    k.center('OFF WORK', y + 9, 'gold', 1);
    y += 19;
  } else {
    k.center("SANTA'S OFF WORK", y, 'snow', 2);
    y += 18;
  }
  k.repeat(ZIG.slice().reverse(), y, snow);
  y += 5;
  k.rect(0, y, k.cols, 21, 'pine');
  k.rect(0, y + 1, k.cols, 1, 'gold');
  k.rect(0, y + 19, k.cols, 1, 'gold');
  const span = 32;
  for (let x = Math.floor(k.cols / 2) % span - span - 7; x < k.cols; x += span) {
    k.art(STAR, x, y + 3, snow);
    k.art(TREE, x + 18, y + 3, { '#': 'sky', o: 'gold' });
  }
  k.repeat(DOTS, y + 23, snow);
}
export const yokeRows = (cols) => (cols < 110 ? 32 : 31) + 5 + 26;

const disc = (k, cx, cy, rx, ry, name, when = () => true) => {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && when(x, y)) k.set(x, y, name);
};

// 96 x 63 ilmek: güneş, deniz ve izindeki Noel Baba.
export function santa(k) {
  const c = Math.floor(k.cols / 2);
  k.rect(0, 0, k.cols, k.rows, 'sky');
  disc(k, c + 27, 13, 9, 10, 'gold');
  for (const [x, y] of [[c - 40, 9], [c - 34, 7], [c - 28, 10]]) disc(k, x, y, 7, 3, 'snow');
  k.rect(0, 35, k.cols, k.rows, 'sea');
  for (let y = 37; y < k.rows; y += 4) for (let x = (y * 3) % 11; x < k.cols; x += 11) k.rect(x, y, 5, 1, 'sky');
  // gövde
  disc(k, c, 64, 25, 20, 'red');
  // külah ve ponpon
  for (let y = 3; y < 17; y++) {
    const w = 2 + (y - 3) * 0.95;
    k.rect(Math.round(c - w + (16 - y) * 0.55), y, Math.round(w * 2), 1, 'red');
  }
  disc(k, c + 12, 4, 3.4, 3.8, 'snow');
  // yüz, sakal
  disc(k, c, 27, 13, 12, 'skin');
  disc(k, c, 38, 16, 15, 'snow', (x, y) => y > 29 || Math.abs(x - c) > 10);
  disc(k, c - 13, 27, 3, 8, 'snow');
  disc(k, c + 13, 27, 3, 8, 'snow');
  disc(k, c, 17, 16, 3.4, 'snow');
  // gözlük
  k.rect(c - 12, 22, 25, 1, 'coal');
  k.rect(c - 11, 23, 10, 5, 'coal');
  k.rect(c + 2, 23, 10, 5, 'coal');
  k.rect(c - 10, 28, 8, 1, 'coal');
  k.rect(c + 3, 28, 8, 1, 'coal');
  for (const x of [c - 9, c + 4]) {
    k.set(x, 25, 'sky');
    k.set(x + 1, 24, 'sky');
    k.set(x + 2, 24, 'sky');
  }
  // burun, bıyık, gülüş
  disc(k, c, 30, 2.4, 2, 'rose');
  disc(k, c - 5, 33, 5, 2, 'snow');
  disc(k, c + 5, 33, 5, 2, 'snow');
  k.rect(c - 3, 36, 7, 1, 'coal');
  k.rect(c - 2, 37, 5, 1, 'rose');
}

export function countdown(k, days, clock) {
  const phone = k.cols < 110;
  k.rect(0, 0, k.cols, k.rows, 'pine');
  k.repeat(ZIG, 2, { '#': 'gold' });
  if (phone) {
    k.center(days, 9, 'snow', 3);
    k.center(days === '1' ? 'DAY OFF' : 'DAYS OFF', 34, 'sky', 1);
    k.center('LEFT', 43, 'sky', 1);
    k.center(clock, 54, 'gold', 1);
  } else {
    const label = days === '1' ? 'DAY OFF LEFT' : 'DAYS OFF LEFT';
    const w = textWidth(days, 4) + 8 + Math.max(textWidth(label), textWidth(clock, 2));
    const x = Math.floor((k.cols - w) / 2);
    k.text(days, x, 9, 'snow', 4);
    k.text(label, x + textWidth(days, 4) + 8, 11, 'sky', 1);
    k.text(clock, x + textWidth(days, 4) + 8, 22, 'gold', 2);
  }
  k.repeat(ZIG, k.rows - 5, { '#': 'gold' });
}
export const countRows = (cols) => (cols < 110 ? 70 : 46);

const SCARF = [['red', 'snow'], ['pine', 'gold'], ['snow', 'red'], ['gold', 'pine']];
export function scarf(k, i, filled) {
  const [a, b] = SCARF[i % 4];
  for (let x = 0; x < filled; x++)
    for (let y = 0; y < k.rows; y++) {
      const edge = x < 2 || x > filled - 3;
      const p = x % 12;
      k.set(x, y, edge ? b : p === 0 || p === 1 || (p === 7 && y % 2 === 0) || ((p === 6 || p === 8) && y % 2) ? b : a);
    }
}

// 34 x 44 ilmek çorap. Dolunca konçtan hediyeler taşar.
export function stocking(k, i, cap, state) {
  const [main, trim] = [['red', 'gold'], ['pine', 'red'], ['sea', 'gold']][i % 3];
  const full = state !== 'open';
  if (full && state !== 'naughty') {
    k.rect(7, 2, 8, 9, 'gold');
    k.rect(10, 2, 2, 9, 'rose');
    k.rect(17, 4, 8, 7, 'sky');
    k.rect(20, 4, 2, 7, 'coal');
  }
  if (state === 'naughty') for (const [x, y, w] of [[8, 5, 7], [15, 3, 8], [19, 6, 7]]) k.rect(x, y, w, 7, 'coal');
  k.rect(8, 16, 17, 14, main);
  const foot = [17, 18, 20, 22, 23, 24, 24, 24, 23, 21];
  foot.forEach((w, y) => k.rect(y > 8 ? 9 : 8, 30 + y, w, 1, main));
  k.rect(8, 35, 5, 4, trim);
  foot.slice(4).forEach((w, y) => k.rect(27, 34 + y, w - 19 + (y > 4 ? 1 : 0), 1, trim));
  for (let x = 9; x < 25; x += 4) {
    k.set(x, 20, 'snow');
    k.set(x + 1, 19, 'snow');
    k.set(x + 2, 20, 'snow');
    k.set(x + 1, 21, 'snow');
    k.set(x + 1, 25, trim);
  }
  k.rect(1, 9, 32, 10, 'coal');
  k.rect(2, 9, 30, 9, 'gold');
  k.rect(1, 9, 32, 10, trim === 'gold' ? 'gold' : 'red');
  k.center(cap, 11, trim === 'gold' ? 'coal' : 'snow', 1);
}
