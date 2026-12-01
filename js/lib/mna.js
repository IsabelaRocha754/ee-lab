// ===== Modified Nodal Analysis (MNA) solver =====
// Solves any linear DC circuit made of resistors, voltage sources,
// current sources and wires.
//
// Input: the same data object used by circuit.js
//   { ground: 'g', parts: [ { id, type, from, to, value, off } ] }
//
// Conventions for each part (from → to):
//   resistor : value in Ω
//   vsource  : value in V, `from` is the − terminal, `to` is the + terminal
//   isource  : value in A, current flows from `from` to `to` inside the source
//   wire     : ideal connection (both ends are the same node)
//   off: true → vsource becomes 0 V (short), isource becomes 0 A (open)
//
// Output:
//   voltage[node]  = node voltage relative to ground
//   parts[id] = { v, i, p }
//     v = V(from) − V(to)
//     i = current through the part, from `from` to `to`
//     p = v · i = power absorbed (negative = supplying power)

export function solveCircuit({ parts, ground }) {
  // ----- 1. merge nodes joined by wires (union-find) -----
  const parent = {};

  function find(node) {
    if (!(node in parent)) parent[node] = node;
    while (parent[node] !== node) {
      parent[node] = parent[parent[node]];
      node = parent[node];
    }
    return node;
  }

  for (const part of parts) {
    find(part.from);
    find(part.to);
    if (part.type === 'wire') parent[find(part.from)] = find(part.to);
  }

  // ----- 2. number the nodes (ground = -1, not an unknown) -----
  const groundRoot = find(ground);
  const index = {};
  let n = 0;
  for (const node in parent) {
    const root = find(node);
    if (root !== groundRoot && !(root in index)) index[root] = n++;
  }
  const idx = node => {
    const root = find(node);
    return root === groundRoot ? -1 : index[root];
  };

  // ----- 3. build the system A · x = z -----
  // unknowns x = [node voltages..., currents of voltage sources...]
  const vsources = parts.filter(p => p.type === 'vsource');
  const size = n + vsources.length;
  const A = Array.from({ length: size }, () => new Array(size).fill(0));
  const z = new Array(size).fill(0);

  const add = (row, col, value) => {
    if (row >= 0 && col >= 0) A[row][col] += value;
  };

  for (const part of parts) {
    const a = idx(part.from);
    const b = idx(part.to);

    if (part.type === 'resistor') {
      const g = 1 / part.value;
      add(a, a, g);
      add(b, b, g);
      add(a, b, -g);
      add(b, a, -g);
    }

    if (part.type === 'isource' && !part.off) {
      if (a >= 0) z[a] -= part.value;   // current leaves `from`
      if (b >= 0) z[b] += part.value;   // and enters `to`
    }
  }

  vsources.forEach((part, k) => {
    const row = n + k;
    const minus = idx(part.from);
    const plus = idx(part.to);
    add(plus, row, 1);
    add(row, plus, 1);
    add(minus, row, -1);
    add(row, minus, -1);
    z[row] = part.off ? 0 : part.value;   // V(+) − V(−) = value
  });

  const x = gaussianElimination(A, z);

  // ----- 4. results -----
  const nodeVoltage = node => {
    const i = idx(node);
    return i < 0 ? 0 : x[i];
  };

  const result = { voltage: {}, parts: {} };

  for (const node in parent) {
    result.voltage[node] = nodeVoltage(node);
  }

  for (const part of parts) {
    if (part.type === 'wire') continue;

    const v = nodeVoltage(part.from) - nodeVoltage(part.to);
    let i = 0;

    if (part.type === 'resistor') i = v / part.value;
    if (part.type === 'isource') i = part.off ? 0 : part.value;
    if (part.type === 'vsource') {
      // x holds the current entering the + terminal; we want from − to +
      i = -x[n + vsources.indexOf(part)];
    }

    result.parts[part.id] = { v, i, p: v * i };
  }

  return result;
}

// Solves A · x = b with partial pivoting
function gaussianElimination(A, b) {
  const size = b.length;
  const M = A.map((row, i) => [...row, b[i]]);   // augmented matrix

  for (let col = 0; col < size; col++) {
    // pick the row with the largest value in this column (stability)
    let pivot = col;
    for (let row = col + 1; row < size; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) {
      throw new Error('Circuit has no unique solution (floating node or loop of voltage sources?)');
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];

    // eliminate this column from the rows below
    for (let row = col + 1; row < size; row++) {
      const factor = M[row][col] / M[col][col];
      for (let k = col; k <= size; k++) M[row][k] -= factor * M[col][k];
    }
  }

  // back substitution
  const x = new Array(size).fill(0);
  for (let row = size - 1; row >= 0; row--) {
    let sum = M[row][size];
    for (let k = row + 1; k < size; k++) sum -= M[row][k] * x[k];
    x[row] = sum / M[row][row];
  }
  return x;
}