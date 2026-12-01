// ===== Superposition animation =====
// Draws the circuit inside <svg> and walks through 4 stages:
// 0 = both sources, 1 = V1 alone, 2 = V2 alone, 3 = sum
// Reads the same sliders as the table widget (#v1, #v2, #r1, #r2, #r3).

const SVG_NS = 'http://www.w3.org/2000/svg';

const root = document.querySelector('#superposition-anim');
const svg = root.querySelector('svg');
const caption = root.querySelector('.anim-caption');
const stepButtons = root.querySelectorAll('[data-step]');
const playButton = root.querySelector('.anim-play');

// ----- geometry (SVG coordinates) -----
const L = 80;      // x of V1
const R = 520;     // x of V2
const M = 300;     // x of node A / R3
const TOP = 70;    // y of top wire
const BOT = 230;   // y of bottom wire
const MID = 150;   // y of sources' center
const SRC_R = 22;  // source circle radius

// ----- small helpers -----
function el(tag, attrs, parent = svg) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  parent.appendChild(node);
  return node;
}

function line(x1, y1, x2, y2, cls = 'wire', parent = svg) {
  return el('line', { x1, y1, x2, y2, class: cls }, parent);
}

// zig-zag resistor between two points (horizontal or vertical)
function resistor(x1, y1, x2, y2) {
  const peaks = 6;
  const amp = 8;
  const points = [[x1, y1]];
  for (let i = 1; i <= peaks; i++) {
    const t = (i - 0.5) / peaks;
    const side = i % 2 ? amp : -amp;
    const x = x1 + (x2 - x1) * t + (y1 === y2 ? 0 : side);
    const y = y1 + (y2 - y1) * t + (y1 === y2 ? side : 0);
    points.push([x, y]);
  }
  points.push([x2, y2]);
  el('polyline', { points: points.join(' '), class: 'wire' });
}

function source(cx, name) {
  const g = el('g', { class: 'source', id: `anim-${name}` });
  const body = el('g', { class: 'source-group' }, g);
  el('circle', { cx, cy: MID, r: SRC_R, class: 'source-body' }, body);
  el('text', { x: cx, y: MID - 6, class: 'source-sign' }, body).textContent = '+';
  el('text', { x: cx, y: MID + 15, class: 'source-sign' }, body).textContent = '−';
  // the wire that replaces the source when it's turned off
  line(cx, MID - SRC_R, cx, MID + SRC_R, 'short', g);
  return g;
}

function label(x, y, anchor = 'middle', cls = 'label') {
  return el('text', { x, y, 'text-anchor': anchor, class: cls });
}

// ----- draw the circuit -----
// wires
line(L, TOP, L, MID - SRC_R);
line(L, MID + SRC_R, L, BOT);
line(R, TOP, R, MID - SRC_R);
line(R, MID + SRC_R, R, BOT);
line(L, TOP, 160, TOP);
line(220, TOP, 380, TOP);
line(440, TOP, R, TOP);
line(M, TOP, M, 120);
line(M, 180, M, BOT);
line(L, BOT, R, BOT);

// resistors
resistor(160, TOP, 220, TOP);   // R1
resistor(380, TOP, 440, TOP);   // R2
resistor(M, 120, M, 180);       // R3

// ground under the middle of the bottom wire
line(M, BOT, M, BOT + 10);
line(M - 14, BOT + 10, M + 14, BOT + 10);
line(M - 9, BOT + 16, M + 9, BOT + 16);
line(M - 4, BOT + 22, M + 4, BOT + 22);

// moving dots = current. Path direction = positive current direction.
const flows = [
  el('path', { d: `M${M} ${BOT} H${L} V${TOP} H${M}`, class: 'flow' }), // I1: up V1, right through R1, into A
  el('path', { d: `M${M} ${BOT} H${R} V${TOP} H${M}`, class: 'flow' }), // I2: up V2, left through R2, into A
  el('path', { d: `M${M} ${TOP} V${BOT}`, class: 'flow' }),             // I3: down through R3
];

// sources drawn after the dots so the circles cover them
const srcV1 = source(L, 'v1');
const srcV2 = source(R, 'v2');

// node A
el('circle', { cx: M, cy: TOP, r: 4, class: 'node' });
label(M + 8, TOP - 8, 'start').textContent = 'A';

// labels that change
const lblV1 = label(L - 32, MID + 5, 'end');
const lblV2 = label(R + 32, MID + 5, 'start');
const lblR1 = label(190, TOP - 18, 'middle', 'label muted');
const lblR2 = label(410, TOP - 18, 'middle', 'label muted');
const lblR3 = label(M + 18, MID + 5, 'start', 'label muted');
const lblVA = label(M, 28, 'middle', 'label strong');
const lblI3 = label(M - 18, MID + 5, 'end');

// ----- math -----
function readValues() {
  const defaults = { v1: 12, v2: 6, r1: 4, r2: 2, r3: 4 };
  const values = {};
  for (const id in defaults) {
    const input = document.getElementById(id);
    values[id] = input ? Number(input.value) : defaults[id];
  }
  return values;
}

// solve the circuit for given source voltages a (left) and b (right)
function solveCase(a, b, { r1, r2, r3 }) {
  const va = (a / r1 + b / r2) / (1 / r1 + 1 / r2 + 1 / r3);
  return {
    va,
    i1: (a - va) / r1,
    i2: (b - va) / r2,
    i3: va / r3,
  };
}

// ----- stages -----
const STAGES = 4;
let stage = 0;
let playing = true;
let currents = [0, 0, 0];

function fmt(n) {
  return n.toFixed(2);
}

function render() {
  const v = readValues();
  const both = solveCase(v.v1, v.v2, v);
  const only1 = solveCase(v.v1, 0, v);
  const only2 = solveCase(0, v.v2, v);

  const now = [both, only1, only2, both][stage];
  currents = [now.i1, now.i2, now.i3];

  // which sources are off
  const v1On = stage !== 2;
  const v2On = stage !== 1;
  srcV1.classList.toggle('off', !v1On);
  srcV2.classList.toggle('off', !v2On);

  // fixed labels
  lblV1.innerHTML = v1On ? `V1 = ${v.v1} V` : 'V1 off';
  lblV2.innerHTML = v2On ? `V2 = ${v.v2} V` : 'V2 off';
  lblR1.textContent = `R1 = ${v.r1} Ω`;
  lblR2.textContent = `R2 = ${v.r2} Ω`;
  lblR3.textContent = `R3 = ${v.r3} Ω`;

  // stage-specific labels
  const sub = ['', '1', '2', ''][stage];
  lblVA.innerHTML =
    `V<tspan class="sub" dy="4">A${sub}</tspan><tspan dy="-4"> = ${fmt(now.va)} V</tspan>`;
  lblI3.innerHTML =
    `I<tspan class="sub" dy="4">3${sub}</tspan><tspan dy="-4"> = ${fmt(now.i3)} A</tspan>`;

  const captions = [
    'Both sources on: this is the real circuit we want to solve.',
    `<strong>V1 alone.</strong> V2 is turned off: a voltage source at 0 V is a <strong>short circuit</strong>. Its contribution: V<sub>A1</sub> = ${fmt(only1.va)} V.`,
    `<strong>V2 alone.</strong> Now V1 is shorted. Its contribution: V<sub>A2</sub> = ${fmt(only2.va)} V.`,
    `<strong>Add them up:</strong> V<sub>A</sub> = V<sub>A1</sub> + V<sub>A2</sub> = ${fmt(only1.va)} + ${fmt(only2.va)} = <strong>${fmt(only1.va + only2.va)} V</strong>, exactly the real circuit's value.`,
  ];
  caption.innerHTML = captions[stage];

  stepButtons.forEach(btn => {
    btn.classList.toggle('active', Number(btn.dataset.step) === stage);
  });

  // hide dots on branches with (almost) no current
  flows.forEach((path, i) => {
    path.style.opacity = Math.abs(currents[i]) < 1e-6 ? 0 : 1;
  });
}

function goTo(n) {
  stage = (n + STAGES) % STAGES;
  render();
  restartTimer();
}

// ----- auto-advance -----
const STAGE_MS = 4500;
let timer = null;

function restartTimer() {
  clearInterval(timer);
  if (playing) timer = setInterval(() => goTo(stage + 1), STAGE_MS);
}

playButton.addEventListener('click', () => {
  playing = !playing;
  playButton.textContent = playing ? '❚❚ Pause' : '▶ Play';
  restartTimer();
});

stepButtons.forEach(btn => {
  btn.addEventListener('click', () => goTo(Number(btn.dataset.step)));
});

// re-draw when any slider of the table widget moves
for (const id of ['v1', 'v2', 'r1', 'r2', 'r3']) {
  document.getElementById(id)?.addEventListener('input', render);
}

// ----- moving dots -----
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const offsets = [0, 0, 0];
let last = performance.now();

function frame(now) {
  const dt = (now - last) / 1000;
  last = now;

  if (!reduceMotion) {
    flows.forEach((path, i) => {
      // speed proportional to current, limited so it stays readable
      const speed = Math.max(-220, Math.min(220, currents[i] * 40));
      offsets[i] -= speed * dt;
      path.style.strokeDashoffset = offsets[i];
    });
  }
  requestAnimationFrame(frame);
}

render();
restartTimer();
requestAnimationFrame(frame);