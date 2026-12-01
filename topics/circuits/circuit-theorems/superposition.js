// ===== Superposition explorer =====
// Uses the shared tools:
//   circuit.js → draws the circuit and handles clicks/highlights
//   mna.js     → solves the circuit for any combination of sources

import { createCircuit } from '../../../js/lib/circuit.js';
import { solveCircuit } from '../../../js/lib/mna.js';

// ----- 1. the circuit, as data -----
const data = {
  ground: 'g',
  nodes: {
    n1: [80, 70],  a: [300, 70],  n2: [520, 70],
    g1: [80, 230], g: [300, 230], g2: [520, 230],
  },
  nodeLabels: { a: 'A' },
  parts: [
    { id: 'V1', type: 'vsource',  from: 'g1', to: 'n1', value: 12, label: 'left' },
    { id: 'R1', type: 'resistor', from: 'n1', to: 'a',  value: 4 },
    { id: 'R2', type: 'resistor', from: 'n2', to: 'a',  value: 2 },
    { id: 'V2', type: 'vsource',  from: 'g2', to: 'n2', value: 6 },
    { id: 'R3', type: 'resistor', from: 'a',  to: 'g',  value: 4 },
    { id: 'w1', type: 'wire',     from: 'g1', to: 'g' },
    { id: 'w2', type: 'wire',     from: 'g',  to: 'g2' },
  ],
};

// ----- 2. draw it -----
const root = document.querySelector('#superposition-explorer');
const circuit = createCircuit(root.querySelector('svg'), data);
const info = root.querySelector('.part-info');
const modeButtons = root.querySelectorAll('[data-mode]');
const steps = document.querySelectorAll('#superposition .steps li');

const sources = data.parts.filter(p => p.type === 'vsource' || p.type === 'isource');

let mode = 'both';      // 'both' or the id of the source acting alone
let selected = 'R3';    // part shown in the info table

// ----- 3. math helpers -----
// solve the circuit with some sources turned off (doesn't change the drawing)
function solveWith(offIds) {
  const parts = data.parts.map(p => ({ ...p, off: offIds.includes(p.id) }));
  return solveCircuit({ ...data, parts });
}

// ids of the sources that are off when `sourceId` acts alone
function othersOf(sourceId) {
  return sources.filter(s => s.id !== sourceId).map(s => s.id);
}

function fmt(n) {
  return (Math.abs(n) < 1e-9 ? 0 : n).toFixed(3);
}

function close(a, b) {
  return Math.abs(a - b) < 1e-6;
}

// ----- 4. render -----
function render() {
  const offIds = mode === 'both' ? [] : othersOf(mode);

  for (const s of sources) circuit.setOff(s.id, offIds.includes(s.id));

  const now = solveWith(offIds);
  circuit.setNodeLabel('a', `A = ${fmt(now.voltage.a)} V`);

  modeButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.mode === mode));
  circuit.select(selected);   // also re-renders the table via onSelect
}

function renderInfo() {
  // one row per source acting alone
  const rows = sources.map(s => ({
    name: `${s.id} alone`,
    mode: s.id,
    r: solveWith(othersOf(s.id)).parts[selected],
  }));

  const sum = rows.reduce(
    (acc, row) => ({ v: acc.v + row.r.v, i: acc.i + row.r.i, p: acc.p + row.r.p }),
    { v: 0, i: 0, p: 0 },
  );
  const real = solveWith([]).parts[selected];
  const mark = (a, b) => (close(a, b) ? '✓' : '✗');

  info.innerHTML = `
    <p><strong>${selected}</strong>: contributions of each source (click another part to change)</p>
    <table class="results">
      <thead>
        <tr><th></th><th>V (V)</th><th>I (A)</th><th>P (W)</th></tr>
      </thead>
      <tbody>
        ${rows.map(row => `
          <tr class="${row.mode === mode ? 'current' : ''}">
            <td>${row.name}</td>
            <td>${fmt(row.r.v)}</td><td>${fmt(row.r.i)}</td><td>${fmt(row.r.p)}</td>
          </tr>`).join('')}
        <tr class="sum">
          <td>Sum</td>
          <td>${fmt(sum.v)} ${mark(sum.v, real.v)}</td>
          <td>${fmt(sum.i)} ${mark(sum.i, real.i)}</td>
          <td>${fmt(sum.p)} ${mark(sum.p, real.p)}</td>
        </tr>
        <tr class="${mode === 'both' ? 'current' : ''}">
          <td>Real (both on)</td>
          <td>${fmt(real.v)}</td><td>${fmt(real.i)}</td><td>${fmt(real.p)}</td>
        </tr>
      </tbody>
    </table>
    <p class="note">Voltage and current add up. Power doesn't: P = V·I is not linear,
      so it must be computed from the <em>total</em> V and I.</p>
  `;
}

// ----- 5. interaction -----
circuit.onSelect(id => {
  selected = id;
  renderInfo();
});

modeButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    mode = btn.dataset.mode;
    render();
  });
});

// steps: clicking one sets the mode and highlights the parts it talks about
steps.forEach(li => {
  li.addEventListener('click', () => {
    const wasActive = li.classList.contains('active');
    steps.forEach(s => s.classList.remove('active'));

    if (wasActive) {
      circuit.highlight([]);
      return;
    }

    li.classList.add('active');
    circuit.highlight(li.dataset.highlight ? li.dataset.highlight.split(',') : []);
    if (li.dataset.mode) mode = li.dataset.mode;
    if (li.dataset.select) selected = li.dataset.select;
    render();
  });
});

// sliders from the table widget → part values
const sliderToPart = { v1: 'V1', v2: 'V2', r1: 'R1', r2: 'R2', r3: 'R3' };
for (const [sliderId, partId] of Object.entries(sliderToPart)) {
  const slider = document.getElementById(sliderId);
  if (!slider) continue;
  circuit.setValue(partId, Number(slider.value));
  slider.addEventListener('input', () => {
    circuit.setValue(partId, Number(slider.value));
    render();
  });
}

render();