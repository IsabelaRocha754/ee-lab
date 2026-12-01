// ===== Circuit renderer =====
// Draws a circuit inside an <svg> from a data object and makes it interactive.
//
// const c = createCircuit(svg, {
//   ground: 'g',                         // node that gets the ground symbol
//   nodes: { a: [300, 70], g: [300, 230], ... },   // positions
//   nodeLabels: { a: 'A' },              // optional text next to nodes
//   parts: [
//     { id: 'R1', type: 'resistor', from: 'n1', to: 'a', value: 4, label: 'above' },
//     { id: 'V1', type: 'vsource',  from: 'g1', to: 'n1', value: 12 },  // from = −, to = +
//     { id: 'I1', type: 'isource',  from: 'g',  to: 'b',  value: 2 },   // arrow from → to
//     { id: 'w1', type: 'wire',     from: 'g1', to: 'g' },
//   ],
// });
//
// c.highlight(['R1', 'R3'])   emphasize parts, dim the rest ([] clears)
// c.setOff('V2', true)        turn a source off (vsource → short, isource → open)
// c.setValue('R1', 10)        change a value (updates the label)
// c.select('R3')              mark a part as selected
// c.onSelect(id => { ... })   run code when a part is clicked
// c.setNodeLabel('a', 'A')    change a node's text
// c.data                      the data object (same one you passed in)

const SVG_NS = 'http://www.w3.org/2000/svg';
const UNITS = { resistor: 'Ω', vsource: 'V', isource: 'A' };

const RES_HALF = 30;   // half-length of the resistor zigzag
const SRC_R = 22;      // source circle radius
const LABEL_GAP = 30;  // distance from the part to its label

export function createCircuit(svg, data) {
  svg.classList.add('circuit');
  svg.innerHTML = '';

  const wireLayer = el('g', { class: 'wires' }, svg);
  const partLayer = el('g', { class: 'parts' }, svg);
  const textLayer = el('g', { class: 'texts' }, svg);

  const groups = {};      // id → <g> of the part
  const labels = {};      // id → <text> of the part
  const nodeTexts = {};   // node → <text>
  const selectCallbacks = [];

  // ----- draw everything -----
  for (const part of data.parts) drawPart(part);
  drawJunctions();
  if (data.ground) drawGround(data.nodes[data.ground]);
  for (const [node, text] of Object.entries(data.nodeLabels ?? {})) {
    const [x, y] = data.nodes[node];
    // centered above the node, higher than the part labels
    nodeTexts[node] = el('text', { x, y: y - 44, 'text-anchor': 'middle', class: 'node-label' }, textLayer);
    nodeTexts[node].textContent = text;
  }

  // ----- drawing helpers -----
  function drawPart(part) {
    const [x1, y1] = data.nodes[part.from];
    const [x2, y2] = data.nodes[part.to];

    if (part.type === 'wire') {
      el('line', { x1, y1, x2, y2, class: 'stroke' }, wireLayer);
      return;
    }

    const len = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / len;   // unit vector along the part
    const uy = (y2 - y1) / len;
    const mid = len / 2;

    // point at distance `s` along the part, shifted `n` sideways
    const P = (s, n = 0) => [x1 + ux * s - uy * n, y1 + uy * s + ux * n];
    const seg = (s1, s2, cls = 'stroke', parent = g) => {
      const [ax, ay] = P(s1);
      const [bx, by] = P(s2);
      return el('line', { x1: ax, y1: ay, x2: bx, y2: by, class: cls }, parent);
    };

    const g = el('g', { class: `part ${part.type}`, 'data-id': part.id }, partLayer);
    groups[part.id] = g;

    // invisible thick line: makes the part easy to click
    seg(0, len, 'hit');

    if (part.type === 'resistor') {
      seg(0, mid - RES_HALF);
      seg(mid + RES_HALF, len);
      const points = [P(mid - RES_HALF)];
      const peaks = 6;
      for (let k = 1; k <= peaks; k++) {
        const s = mid - RES_HALF + (2 * RES_HALF) * (k - 0.5) / peaks;
        points.push(P(s, k % 2 ? 8 : -8));
      }
      points.push(P(mid + RES_HALF));
      el('polyline', { points: points.join(' '), class: 'stroke' }, g);
    }

    if (part.type === 'vsource' || part.type === 'isource') {
      seg(0, mid - SRC_R);
      seg(mid + SRC_R, len);

      const symbol = el('g', { class: 'symbol' }, g);
      const [cx, cy] = P(mid);
      el('circle', { cx, cy, r: SRC_R, class: 'stroke body' }, symbol);

      if (part.type === 'vsource') {
        // + near the `to` end, − near the `from` end (drawn upright on screen)
        const [px, py] = P(mid + 10);
        const [mx, my] = P(mid - 10);
        el('line', { x1: px - 5, y1: py, x2: px + 5, y2: py, class: 'stroke sign' }, symbol);
        el('line', { x1: px, y1: py - 5, x2: px, y2: py + 5, class: 'stroke sign' }, symbol);
        el('line', { x1: mx - 5, y1: my, x2: mx + 5, y2: my, class: 'stroke sign' }, symbol);
        // the wire that appears when the source is off (0 V = short circuit)
        seg(mid - SRC_R, mid + SRC_R, 'short');
      } else {
        // arrow from `from` to `to`; when off it simply disappears (0 A = open)
        seg(mid - 12, mid + 12, 'stroke', symbol);
        const head = [P(mid + 4, -6), P(mid + 12), P(mid + 4, 6)];
        el('polyline', { points: head.join(' '), class: 'stroke' }, symbol);
      }
    }

    // label beside the part
    const side = part.label ?? (Math.abs(ux) > Math.abs(uy) ? 'above' : 'right');
    const offsets = {
      above: [0, -LABEL_GAP, 'middle'],
      below: [0, LABEL_GAP + 10, 'middle'],
      left: [-LABEL_GAP, 5, 'end'],
      right: [LABEL_GAP, 5, 'start'],
    };
    const [dx, dy, anchor] = offsets[side];
    const [cx, cy] = P(mid);
    labels[part.id] = el('text', { x: cx + dx, y: cy + dy, 'text-anchor': anchor, class: 'label' }, textLayer);
    labels[part.id].textContent = labelText(part);

    g.addEventListener('click', () => select(part.id));
    if (part.off) g.classList.add('off');
  }

  // dot on every node where 3 or more connections meet
  function drawJunctions() {
    const count = {};
    for (const part of data.parts) {
      count[part.from] = (count[part.from] ?? 0) + 1;
      count[part.to] = (count[part.to] ?? 0) + 1;
    }
    for (const [node, n] of Object.entries(count)) {
      if (n >= 3) {
        const [cx, cy] = data.nodes[node];
        el('circle', { cx, cy, r: 4, class: 'junction' }, wireLayer);
      }
    }
  }

  function drawGround([x, y]) {
    const g = el('g', { class: 'ground' }, wireLayer);
    el('line', { x1: x, y1: y, x2: x, y2: y + 10, class: 'stroke' }, g);
    el('line', { x1: x - 14, y1: y + 10, x2: x + 14, y2: y + 10, class: 'stroke' }, g);
    el('line', { x1: x - 9, y1: y + 16, x2: x + 9, y2: y + 16, class: 'stroke' }, g);
    el('line', { x1: x - 4, y1: y + 22, x2: x + 4, y2: y + 22, class: 'stroke' }, g);
  }

  function labelText(part) {
    return `${part.id} = ${part.value} ${UNITS[part.type] ?? ''}`;
  }

  function getPart(id) {
    const part = data.parts.find(p => p.id === id);
    if (!part) throw new Error(`No part with id "${id}"`);
    return part;
  }

  // ----- public functions -----
  function highlight(ids = []) {
    svg.classList.toggle('has-highlight', ids.length > 0);
    for (const [id, g] of Object.entries(groups)) {
      g.classList.toggle('highlight', ids.includes(id));
    }
  }

  function setOff(id, isOff) {
    getPart(id).off = isOff;
    groups[id].classList.toggle('off', isOff);
  }

  function setValue(id, value) {
    const part = getPart(id);
    part.value = value;
    labels[id].textContent = labelText(part);
  }

  function select(id) {
    for (const [partId, g] of Object.entries(groups)) {
      g.classList.toggle('selected', partId === id);
    }
    selectCallbacks.forEach(callback => callback(id, getPart(id)));
  }

  function onSelect(callback) {
    selectCallbacks.push(callback);
  }

  function setNodeLabel(node, text) {
    if (nodeTexts[node]) nodeTexts[node].textContent = text;
  }

  return { data, highlight, setOff, setValue, select, onSelect, setNodeLabel };
}

// create an SVG element with attributes and add it to `parent`
function el(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent.appendChild(node);
  return node;
}