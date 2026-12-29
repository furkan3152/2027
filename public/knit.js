// Örgü motoru: her hücre bir ilmek. Izgaraya renk yazılır, motor onu yün gibi çizer.

export const YARN = {
  red: '#b5172d', snow: '#f1f5fb', pine: '#0d4a3e', sky: '#8fc8ee', gold: '#f7b731',
  skin: '#f0b596', coal: '#1c1d2b', rose: '#d9536a', sea: '#2f86b8',
};
const NAMES = Object.keys(YARN);
export const still = matchMedia('(prefers-reduced-motion: reduce)');

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

const DEEP = NAMES.map((n) => shade(YARN[n], -0.3));

// Tek ilmek: ortada buluşan iki eğik tel.
const sprites = new Map();
function sprite(name, w, dpr) {
  const key = name + w + dpr;
  if (sprites.has(key)) return sprites.get(key);
  const c = document.createElement('canvas');
  const W = w * dpr;
  c.width = Math.ceil(W * 1.2);
  c.height = Math.ceil(W * 1.5);
  const g = c.getContext('2d');
  g.translate(c.width / 2, 0);
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    g.beginPath();
    g.moveTo(0, W * 1.32);
    g.bezierCurveTo(W * 0.04, W * 0.95, W * 0.12, W * 0.55, W * 0.4, W * 0.16);
    g.bezierCurveTo(W * 0.56, W * 0.12, W * 0.56, W * 0.5, W * 0.5, W * 0.66);
    g.bezierCurveTo(W * 0.4, W * 0.98, W * 0.2, W * 1.2, 0, W * 1.32);
    const l = g.createLinearGradient(W * 0.1, W * 0.5, W * 0.5, W * 0.8);
    l.addColorStop(0, shade(YARN[name], -0.2));
    l.addColorStop(0.5, shade(YARN[name], side < 0 ? 0.1 : 0.03));
    l.addColorStop(1, shade(YARN[name], -0.16));
    g.fillStyle = l;
    g.fill();
    g.strokeStyle = shade(YARN[name], -0.34);
    g.lineWidth = Math.max(0.5, W * 0.045);
    g.stroke();
    if (W > 9) {
      g.strokeStyle = shade(YARN[name], -0.13);
      g.beginPath();
      g.moveTo(W * 0.12, W * 1.02);
      g.quadraticCurveTo(W * 0.24, W * 0.6, W * 0.44, W * 0.34);
      g.stroke();
    }
    g.restore();
  }
  sprites.set(key, c);
  return c;
}

export const ROW = 0.86; // satır yüksekliği / ilmek genişliği

export class Knit {
  constructor(canvas, { base = 'red', tug = false, clear = false } = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.base = base;
    this.clear = clear; // zemin ilmekleri çizilmez, arkası görünür
    this.pull = null;
    if (tug && !still.matches) this.listen();
  }
  // Izgarayı kurar. `size` ilmek genişliği (piksel).
  size(cols, rows, size) {
    this.dpr = Math.min(2, devicePixelRatio || 1);
    Object.assign(this, { cols, rows, s: size });
    this.cells = new Uint8Array(cols * rows).fill(NAMES.indexOf(this.base));
    this.shown = null;
    this.canvas.width = Math.round(cols * size * this.dpr);
    this.canvas.height = Math.round(rows * size * ROW * this.dpr);
    this.canvas.style.width = cols * size + 'px';
    this.canvas.style.height = rows * size * ROW + 'px';
    return this;
  }
  set(x, y, name) {
    if (x >= 0 && y >= 0 && x < this.cols && y < this.rows) this.cells[y * this.cols + x] = NAMES.indexOf(name);
  }
  rect(x, y, w, h, name) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, name);
  }
  // Harf haritası: '.' boş, diğerleri `key` içindeki renk.
  art(rows, x, y, key) {
    rows.forEach((r, j) => [...r].forEach((c, i) => key[c] && this.set(x + i, y + j, key[c])));
  }
  repeat(rows, y, key, offset = 0) {
    const w = rows[0].length;
    const mid = Math.floor(this.cols / 2) + offset;
    rows.forEach((r, j) => {
      for (let x = 0; x < this.cols; x++) {
        const c = r[(((x - mid) % w) + w) % w];
        if (key[c]) this.set(x, y + j, key[c]);
      }
    });
  }
  text(str, x, y, name, k = 1) {
    let at = x;
    for (const ch of str) {
      const glyph = FONT[ch] || FONT['?'];
      glyph.forEach((r, j) => [...r].forEach((c, i) => c === '#' && this.rect(at + i * k, y + j * k, k, k, name)));
      at += (glyph[0].length + 1) * k;
    }
  }
  center(str, y, name, k = 1) {
    this.text(str, Math.floor((this.cols - textWidth(str, k)) / 2), y, name, k);
  }

  draw(limit = this.rows) {
    const { g, dpr, s, cols, pull } = this;
    const w = s * dpr;
    const h = w * ROW;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const ox = (Math.ceil(w * 1.2) - w) / 2;
    const skip = this.clear ? NAMES.indexOf(this.base) : -1;
    // İlmek aralarından kendi yününün koyusu görünsün.
    for (let y = 0; y < limit; y++)
      for (let x = 0, from = 0; x < cols; x++) {
        const c = this.cells[y * cols + x];
        if (x + 1 < cols && this.cells[y * cols + x + 1] === c) continue;
        if (c !== skip) {
          g.fillStyle = DEEP[c];
          g.fillRect(from * w, y * h, (x + 1 - from) * w + 0.5, h + 0.5);
        }
        from = x + 1;
      }
    for (let y = -1; y < limit; y++)
      for (let x = 0; x < cols; x++) {
        const c = this.cells[Math.max(0, y) * cols + x];
        if (c === skip) continue;
        const img = sprite(NAMES[c], s, dpr);
        let px = x * w - ox;
        let py = y * h - h * 0.12;
        if (pull) {
          const dx = x * s + s / 2 - pull.x;
          const dy = y * s * ROW - pull.y;
          const f = Math.exp(-(dx * dx + dy * dy) / 2600) * dpr;
          px += pull.vx * f;
          py += pull.vy * f;
        }
        g.drawImage(img, px, py);
      }
  }
  // İlk görünüş: kazak yukarıdan aşağı örülür.
  knitIn(ms = 1100) {
    if (still.matches || document.hidden) return this.draw();
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      this.draw(Math.ceil(p * this.rows));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // İmleç yünü çeker, bırakınca geri esner.
  listen() {
    let raf = 0;
    const run = () => {
      const p = this.pull;
      if (!p) return (raf = 0);
      p.ax = (p.ax + (p.tx - p.vx) * 0.16) * 0.78;
      p.ay = (p.ay + (p.ty - p.vy) * 0.16) * 0.78;
      p.vx += p.ax;
      p.vy += p.ay;
      p.tx *= 0.86;
      p.ty *= 0.86;
      if (Math.abs(p.vx) + Math.abs(p.vy) + Math.abs(p.ax) + Math.abs(p.ay) + Math.abs(p.tx) + Math.abs(p.ty) < 0.15) this.pull = null;
      this.draw();
      raf = requestAnimationFrame(run);
    };
    this.canvas.addEventListener('pointermove', (e) => {
      const b = this.canvas.getBoundingClientRect();
      const p = (this.pull ||= { vx: 0, vy: 0, ax: 0, ay: 0, tx: 0, ty: 0 });
      p.x = e.clientX - b.left;
      p.y = e.clientY - b.top;
      const lim = (v) => Math.max(-16, Math.min(16, v));
      p.tx = lim(p.tx + e.movementX * 0.9);
      p.ty = lim(p.ty + e.movementY * 0.9);
      raf ||= requestAnimationFrame(run);
    });
  }
}

export const textWidth = (str, k = 1) => ([...str].reduce((n, c) => n + (FONT[c] || FONT['?'])[0].length + 1, 0) - 1) * k;

// Sayfa zemini: aynı ilmekten dikişsiz bir döşeme.
export function fabric(name, size) {
  const c = document.createElement('canvas');
  const k = new Knit(c, { base: name });
  k.size(4, 6, size);
  k.dpr = 2;
  c.width = Math.round(4 * size * 2);
  c.height = Math.round(6 * size * ROW * 2);
  const g = c.getContext('2d');
  const img = sprite(name, size, 2);
  const w = size * 2;
  g.fillStyle = shade(YARN[name], -0.3);
  g.fillRect(0, 0, c.width, c.height);
  const ox = (Math.ceil(w * 1.2) - w) / 2;
  for (let y = -2; y < 7; y++) for (let x = -1; x < 5; x++) g.drawImage(img, x * w - ox, y * w * ROW - w * ROW * 0.12);
  return { url: c.toDataURL(), w: 4 * size, h: 6 * size * ROW };
}

const F = (s) => s.split('/');
export const FONT = {
  ' ': F('.../.../.../.../.../.../...'), '?': F('.###./#...#/....#/..##./..#../...../..#..'),
  "'": F('#/#/./././././.').slice(0, 7), '.': F('./././././././#').slice(1), ':': F('./#/#/./#/#/.'), '!': F('#/#/#/#/#/./#'), '-': F('.../.../.../###/.../.../...'), '%': F('##..#/##..#/...#./..#../.#.../#..##/#..##'),
  A: F('.###./#...#/#...#/#####/#...#/#...#/#...#'), B: F('####./#...#/#...#/####./#...#/#...#/####.'),
  C: F('.####/#..../#..../#..../#..../#..../.####'), D: F('####./#...#/#...#/#...#/#...#/#...#/####.'),
  E: F('#####/#..../#..../####./#..../#..../#####'), F: F('#####/#..../#..../####./#..../#..../#....'),
  G: F('.####/#..../#..../#..##/#...#/#...#/.###.'), H: F('#...#/#...#/#...#/#####/#...#/#...#/#...#'),
  I: F('###/.#./.#./.#./.#./.#./###'), J: F('..###/...#./...#./...#./...#./#..#./.##..'),
  K: F('#...#/#..#./#.#../##.../#.#../#..#./#...#'), L: F('#..../#..../#..../#..../#..../#..../#####'),
  M: F('#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#'), N: F('#...#/##..#/#.#.#/#.#.#/#..##/#...#/#...#'),
  O: F('.###./#...#/#...#/#...#/#...#/#...#/.###.'), P: F('####./#...#/#...#/####./#..../#..../#....'),
  Q: F('.###./#...#/#...#/#...#/#.#.#/#..#./.##.#'), R: F('####./#...#/#...#/####./#.#../#..#./#...#'),
  S: F('.####/#..../#..../.###./....#/....#/####.'), T: F('#####/..#../..#../..#../..#../..#../..#..'),
  U: F('#...#/#...#/#...#/#...#/#...#/#...#/.###.'), V: F('#...#/#...#/#...#/#...#/#...#/.#.#./..#..'),
  W: F('#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#'), X: F('#...#/#...#/.#.#./..#../.#.#./#...#/#...#'),
  Y: F('#...#/#...#/.#.#./..#../..#../..#../..#..'), Z: F('#####/....#/...#./..#../.#.../#..../#####'),
  0: F('.###./#...#/#...#/#...#/#...#/#...#/.###.'), 1: F('..#../.##../..#../..#../..#../..#../.###.'),
  2: F('.###./#...#/....#/...#./..#../.#.../#####'), 3: F('####./....#/....#/.###./....#/....#/####.'),
  4: F('#...#/#...#/#...#/#####/....#/....#/....#'), 5: F('#####/#..../#..../####./....#/....#/####.'),
  6: F('.###./#..../#..../####./#...#/#...#/.###.'), 7: F('#####/....#/....#/...#./..#../..#../..#..'),
  8: F('.###./#...#/#...#/.###./#...#/#...#/.###.'), 9: F('.###./#...#/#...#/.####/....#/....#/.###.'),
};
