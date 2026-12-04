// Nonogram solver: bitset-automaton line solving, propagation,
// full probing with intersection deductions, and branching search.
// Deterministic: the search budget counts work, never the clock.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const FILLED = 1;
const EMPTY = 2;

// A line's clue automaton has one state per gap and per block cell,
// laid out in order: gap, block cells, gap, block cells, ..., gap.
// From a state, emitting a filled cell moves to the next state when
// that state is a block cell; emitting an empty cell stays in a gap
// or moves from a block's last cell into the following gap.  So a
// whole set of states fits in a BigInt and transitions are shifts.
function makeLine(cells, perp, clue) {
  let gap = 0n;
  let block = 0n;
  let end = 0n;
  let pos = 0;
  gap |= 1n << BigInt(pos);
  for (const len of clue) {
    for (let r = 0; r < len; r++) {
      pos++;
      block |= 1n << BigInt(pos);
      if (r === len - 1) end |= 1n << BigInt(pos);
    }
    pos++;
    gap |= 1n << BigInt(pos);
  }
  let accept = 1n << BigInt(pos);
  if (clue.length > 0) accept |= 1n << BigInt(pos - 1);
  // State types for the belief-propagation DP: 0 gap, 1 block cell,
  // 2 a block's last cell.  Transitions mirror the bitset version.
  const types = [0];
  for (const len of clue) {
    for (let r = 0; r < len; r++) types.push(r === len - 1 ? 2 : 1);
    types.push(0);
  }
  const states = types.length;
  const emptyNext = new Int16Array(states);
  const fillNext = new Int16Array(states);
  const acceptArr = new Uint8Array(states);
  for (let s = 0; s < states; s++) {
    emptyNext[s] = types[s] === 0 ? s : types[s] === 2 ? s + 1 : -1;
    fillNext[s] = s + 1 < states && types[s + 1] !== 0 ? s + 1 : -1;
    acceptArr[s] = s === states - 1 ||
      (clue.length > 0 && s === states - 2) ? 1 : 0;
  }
  return {
    cells, perp, clue, n: cells.length, gap, block, end, accept,
    fwd: new Array(cells.length + 1),
    states, emptyNext, fillNext, acceptArr,
  };
}

function makePuzzle(text) {
  const rows = text.trim().split("\n").map((s) => s.trim());
  const [w, h] = rows[0].split(/\s+/).map(Number);
  const clueOf = (s) =>
    s === "" ? [] : s.split(/\s+/).map(Number).filter((x) => x > 0);
  const lines = [];
  for (let y = 0; y < h; y++) {
    const cells = [];
    const perp = [];
    for (let x = 0; x < w; x++) {
      cells.push(y * w + x);
      perp.push(h + x);
    }
    lines.push(makeLine(Int32Array.from(cells), Int32Array.from(perp),
      clueOf(rows[1 + y] || "")));
  }
  for (let x = 0; x < w; x++) {
    const cells = [];
    const perp = [];
    for (let y = 0; y < h; y++) {
      cells.push(y * w + x);
      perp.push(y);
    }
    lines.push(makeLine(Int32Array.from(cells), Int32Array.from(perp),
      clueOf(rows[1 + h + x] || "")));
  }
  return { w, h, lines, area: w * h, work: 0, budget: 0 };
}

// Solve one line against the grid.  Returns false on contradiction,
// else fills `out` with [cellIndex, value] pairs the line forces.
function solveLine(p, line, grid, out) {
  p.work += line.n * 9;
  if (p.work > p.budget) throw BUDGET;
  const { cells, n, gap, block, end, accept, fwd } = line;
  fwd[0] = 1n;
  for (let i = 0; i < n; i++) {
    const s = fwd[i];
    const v = grid[cells[i]];
    let next = 0n;
    if (v !== FILLED) next |= (s & gap) | ((s & end) << 1n);
    if (v !== EMPTY) next |= (s << 1n) & block;
    if (next === 0n) return false;
    fwd[i + 1] = next;
  }
  if ((fwd[n] & accept) === 0n) return false;
  let back = accept;
  for (let i = n - 1; i >= 0; i--) {
    const v = grid[cells[i]];
    if (v === 0) {
      const s = fwd[i];
      const canEmpty = (s & ((back & gap) | ((back >> 1n) & end))) !== 0n;
      const canFill = (s & ((back & block) >> 1n)) !== 0n;
      if (!canEmpty && !canFill) return false;
      if (canFill && !canEmpty) out.push(i, FILLED);
      else if (canEmpty && !canFill) out.push(i, EMPTY);
    }
    if (v === FILLED) back = (back & block) >> 1n;
    else if (v === EMPTY) back = (back & gap) | ((back >> 1n) & end);
    else back = ((back & gap) | ((back >> 1n) & end)) |
      ((back & block) >> 1n);
    if (back === 0n) return false;
  }
  return true;
}

const BUDGET = { budget: true };

// Propagate forced cells starting from the given dirty lines.
// Returns the number of newly decided cells, or -1 on contradiction.
function propagate(p, grid, dirty) {
  const queue = dirty.slice();
  const inQueue = new Uint8Array(p.lines.length);
  for (const li of queue) inQueue[li] = 1;
  const out = [];
  let decided = 0;
  for (let head = 0; head < queue.length; head++) {
    const li = queue[head];
    inQueue[li] = 0;
    const line = p.lines[li];
    out.length = 0;
    if (!solveLine(p, line, grid, out)) return -1;
    for (let k = 0; k < out.length; k += 2) {
      const cell = line.cells[out[k]];
      if (grid[cell] === 0) {
        grid[cell] = out[k + 1];
        decided++;
        const perp = line.perp[out[k]];
        if (!inQueue[perp]) {
          inQueue[perp] = 1;
          queue.push(perp);
        }
      } else if (grid[cell] !== out[k + 1]) {
        return -1;
      }
    }
  }
  return decided;
}

// grid is already propagated and consistent.  Returns a solved grid
// or null.  Probing tries both values of every unknown cell: a value
// that contradicts is ruled out, and cells decided the same way by
// both values are forced.  When probing forces nothing new, branch
// on the cell whose two sides both decide the most.
function search(p, grid, known) {
  for (;;) {
    if (known === p.area) return grid;
    const unknowns = [];
    for (let i = 0; i < p.area; i++) if (grid[i] === 0) unknowns.push(i);
    // Probe only the most promising cells when many are unknown:
    // those in lines that are already closest to decided.
    let probeList = unknowns;
    if (unknowns.length > 400) {
      const rowU = new Int32Array(p.h);
      const colU = new Int32Array(p.w);
      for (const i of unknowns) {
        rowU[Math.floor(i / p.w)]++;
        colU[i % p.w]++;
      }
      probeList = unknowns.slice().sort((a, b) => {
        const sa = rowU[Math.floor(a / p.w)] + colU[a % p.w];
        const sb = rowU[Math.floor(b / p.w)] + colU[b % p.w];
        return sa - sb || a - b;
      }).slice(0, 160);
    }
    const deduced = new Int8Array(p.area);
    let deductionCount = 0;
    let best = null;
    for (const cell of probeList) {
      const sides = [];
      for (const value of [FILLED, EMPTY]) {
        const trial = Int8Array.from(grid);
        trial[cell] = value;
        const y = Math.floor(cell / p.w);
        const x = cell % p.w;
        const gained = propagate(p, trial, [y, p.h + x]);
        sides.push(gained < 0 ? null : { grid: trial, gained: gained + 1 });
      }
      const [a, b] = sides;
      if (a === null && b === null) return null;
      if (a === null || b === null) {
        const forced = a === null ? EMPTY : FILLED;
        if (deduced[cell] === 0) deductionCount++;
        deduced[cell] = forced;
        continue;
      }
      p.work += p.area >> 4;
      if (p.work > p.budget) throw BUDGET;
      for (let i = 0; i < p.area; i++) {
        if (grid[i] === 0 && a.grid[i] !== 0 && a.grid[i] === b.grid[i]) {
          if (deduced[i] === 0) deductionCount++;
          deduced[i] = a.grid[i];
        }
      }
      const score = Math.min(a.gained, b.gained) * 100000 +
        a.gained + b.gained;
      if (best === null || score > best.score) {
        best = { cell, score, sides };
      }
    }
    if (deductionCount === 0) {
      // Branch on the most constraining cell, wider side first.
      const order = best.sides[0].gained >= best.sides[1].gained
        ? [0, 1] : [1, 0];
      for (const s of order) {
        const side = best.sides[s];
        const solved = search(p, side.grid, known + side.gained);
        if (solved !== null) return solved;
      }
      return null;
    }
    const dirty = [];
    for (let i = 0; i < p.area; i++) {
      if (deduced[i] !== 0 && grid[i] === 0) {
        grid[i] = deduced[i];
        known++;
        dirty.push(Math.floor(i / p.w), p.h + (i % p.w));
      }
    }
    const gained = propagate(p, grid, dirty);
    if (gained < 0) return null;
    known += gained;
  }
}

// ---- Belief propagation over row/column factors ----
// Each line is a factor enforcing its clue; each cell sits in one
// row factor and one column factor.  A factor receives extrinsic
// log-odds from the other side, runs forward-backward over its clue
// automaton, and sends back each cell's extrinsic log-odds.  This
// decodes dense random puzzles where line solving alone stalls.
function sigmoid(x) {
  return x >= 0 ? 1 / (1 + Math.exp(-x)) : Math.exp(x) / (1 + Math.exp(x));
}

function lineMarginals(p, line, grid, input, output, damp, alpha, beta,
    probs) {
  p.work += line.n * line.states;
  if (p.work > p.budget) throw BUDGET;
  const { cells, n, states: S, emptyNext, fillNext, acceptArr } = line;
  alpha.fill(0, 0, (n + 1) * S);
  alpha[0] = 1;
  for (let i = 0; i < n; i++) {
    const cell = cells[i];
    const a = grid[cell] === FILLED ? 1
      : grid[cell] === EMPTY ? 0 : sigmoid(input[cell]);
    probs[i] = a;
    const base = i * S;
    const next = (i + 1) * S;
    let sum = 0;
    for (let s = 0; s < S; s++) {
      const av = alpha[base + s];
      if (av === 0) continue;
      const en = emptyNext[s];
      if (en >= 0) alpha[next + en] += av * (1 - a);
      const fn = fillNext[s];
      if (fn >= 0) alpha[next + fn] += av * a;
    }
    for (let s = 0; s < S; s++) sum += alpha[next + s];
    if (sum === 0) return false;
    const inv = 1 / sum;
    for (let s = 0; s < S; s++) alpha[next + s] *= inv;
  }
  beta.fill(0, 0, (n + 1) * S);
  let bsum = 0;
  for (let s = 0; s < S; s++) {
    beta[n * S + s] = acceptArr[s];
    bsum += acceptArr[s];
  }
  for (let s = 0; s < S; s++) beta[n * S + s] /= bsum;
  for (let i = n - 1; i >= 0; i--) {
    const a = probs[i];
    const base = i * S;
    const next = (i + 1) * S;
    let sum = 0;
    for (let s = 0; s < S; s++) {
      let val = 0;
      const en = emptyNext[s];
      if (en >= 0) val += (1 - a) * beta[next + en];
      const fn = fillNext[s];
      if (fn >= 0) val += a * beta[next + fn];
      beta[base + s] = val;
      sum += val;
    }
    if (sum === 0) return false;
    const inv = 1 / sum;
    for (let s = 0; s < S; s++) beta[base + s] *= inv;
  }
  for (let i = 0; i < n; i++) {
    const cell = cells[i];
    if (grid[cell] !== 0) {
      output[cell] = grid[cell] === FILLED ? 25 : -25;
      continue;
    }
    const a = probs[i];
    const base = i * S;
    const next = (i + 1) * S;
    let fillMass = 0;
    let emptyMass = 0;
    for (let s = 0; s < S; s++) {
      const av = alpha[base + s];
      if (av === 0) continue;
      const fn = fillNext[s];
      if (fn >= 0) fillMass += av * beta[next + fn];
      const en = emptyNext[s];
      if (en >= 0) emptyMass += av * beta[next + en];
    }
    const pf = a * fillMass;
    const pe = (1 - a) * emptyMass;
    if (pf + pe === 0) return false;
    let post = pf / (pf + pe);
    post = Math.min(1 - 1e-12, Math.max(1e-12, post));
    let extrinsic = (Math.log(post / (1 - post)) - input[cell]) *
      p.bpScale;
    extrinsic = Math.max(-12, Math.min(12, extrinsic));
    output[cell] = output[cell] * damp + extrinsic * (1 - damp);
  }
  return true;
}

function verifyGrid(p, grid) {
  for (const line of p.lines) {
    let idx = 0;
    let run = 0;
    for (let i = 0; i <= line.n; i++) {
      const filled = i < line.n && grid[line.cells[i]] === FILLED;
      if (filled) run++;
      else if (run > 0) {
        if (line.clue[idx++] !== run) return false;
        run = 0;
      }
    }
    if (idx !== line.clue.length) return false;
  }
  return true;
}

// Run BP, then repeatedly fix the most confident unknown cells and
// propagate exactly.  Returns a verified solved grid or null.
function bpSolve(p, rootGrid, rootKnown, opts) {
  const grid = Int8Array.from(rootGrid);
  let known = rootKnown;
  p.bpScale = opts.scale;
  const rowMsg = new Float64Array(p.area);
  const colMsg = new Float64Array(p.area);
  if (opts.pertSeed !== 0) {
    let state = opts.pertSeed >>> 0;
    const rng = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = 0; i < p.area; i++) {
      rowMsg[i] = (rng() - 0.5) * 1.2;
      colMsg[i] = (rng() - 0.5) * 1.2;
    }
  }
  let maxStates = 0;
  for (const line of p.lines) maxStates = Math.max(maxStates, line.states);
  const bufSize = (Math.max(p.w, p.h) + 1) * maxStates;
  const alpha = new Float64Array(bufSize);
  const beta = new Float64Array(bufSize);
  const probs = new Float64Array(Math.max(p.w, p.h));
  p.bpBest = null;
  p.bpBestBelief = null;
  p.bpBestBad = Infinity;
  p.bpFixed = null;
  p.bpFixedKnown = 0;
  for (let round = 0; round < 80; round++) {
    const iterations = round === 0 ? opts.iters0 : opts.iters;
    for (let it = 0; it < iterations; it++) {
      for (let y = 0; y < p.h; y++) {
        if (!lineMarginals(p, p.lines[y], grid, colMsg, rowMsg,
          opts.damp, alpha, beta, probs)) return null;
      }
      for (let x = 0; x < p.w; x++) {
        if (!lineMarginals(p, p.lines[p.h + x], grid, rowMsg, colMsg,
          opts.damp, alpha, beta, probs)) return null;
      }
    }
    const belief = new Float64Array(p.area);
    const rounded = new Int8Array(p.area);
    for (let i = 0; i < p.area; i++) {
      belief[i] = rowMsg[i] + colMsg[i];
      rounded[i] = grid[i] !== 0 ? grid[i]
        : belief[i] >= 0 ? FILLED : EMPTY;
    }
    if (verifyGrid(p, rounded)) return rounded;
    const unknowns = [];
    for (let i = 0; i < p.area; i++) if (grid[i] === 0) unknowns.push(i);
    let badLines = 0;
    for (const line of p.lines) {
      let idx = 0;
      let run = 0;
      let ok = true;
      for (let i = 0; i <= line.n; i++) {
        const filled = i < line.n && rounded[line.cells[i]] === FILLED;
        if (filled) run++;
        else if (run > 0) {
          if (line.clue[idx++] !== run) ok = false;
          run = 0;
        }
      }
      if (!ok || idx !== line.clue.length) badLines++;
    }
    let roundedCost = 0;
    for (const line of p.lines) roundedCost += lineCost(line, rounded);
    if (roundedCost < p.bpBestBad) {
      p.bpBestBad = roundedCost;
      p.bpBest = rounded;
      p.bpBestBelief = belief;
    }
    // Give up early when beliefs stay far from any solution; the
    // remaining budget is better spent on local search.
    if (round >= 4 && badLines > p.lines.length * 0.82 &&
      known < p.area * 0.35) return null;
    if (unknowns.length === 0) return verifyGrid(p, grid) ? grid : null;
    unknowns.sort((a, b) =>
      Math.abs(belief[b]) - Math.abs(belief[a]) || a - b);
    const fixFrac = opts.fixFrac *
      (badLines < p.lines.length * 0.15 ? 3 : 1);
    const fixCount = Math.min(unknowns.length,
      Math.max(3, Math.ceil(unknowns.length * fixFrac)));
    const dirty = [];
    for (let k = 0; k < fixCount; k++) {
      const cell = unknowns[k];
      grid[cell] = belief[cell] >= 0 ? FILLED : EMPTY;
      known++;
      dirty.push(Math.floor(cell / p.w), p.h + (cell % p.w));
    }
    const gained = propagate(p, grid, dirty);
    if (gained < 0) return null;
    known += gained;
    p.bpFixed = Int8Array.from(grid);
    p.bpFixedKnown = known;
    if (known === p.area) return verifyGrid(p, grid) ? grid : null;
  }
  return null;
}

// ---- Min-conflicts local search ----
// Cost of a line is how far its run lengths are from its clue.
// Repeatedly pick a violated line and flip the cell in it that
// reduces total cost most, with occasional random walks and
// restarts from the best grid seen.  The PRNG is seeded from the
// puzzle itself, so runs are deterministic.
function lineCost(line, grid) {
  let idx = 0;
  let run = 0;
  let cost = 0;
  for (let i = 0; i <= line.n; i++) {
    const filled = i < line.n && grid[line.cells[i]] === FILLED;
    if (filled) {
      run++;
    } else if (run > 0) {
      cost += idx < line.clue.length
        ? Math.abs(run - line.clue[idx]) : run + 1;
      idx++;
      run = 0;
    }
  }
  for (; idx < line.clue.length; idx++) cost += line.clue[idx] + 1;
  return cost;
}

function localSearch(p, start, locked, seed) {
  let state = seed >>> 0;
  const rng = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const grid = new Int8Array(p.area);
  if (start !== null) {
    grid.set(start);
  } else {
    for (let y = 0; y < p.h; y++) {
      const clue = p.lines[y].clue;
      let filled = 0;
      for (const len of clue) filled += len;
      const prob = filled / p.w;
      for (let x = 0; x < p.w; x++) {
        grid[y * p.w + x] = rng() < prob ? FILLED : EMPTY;
      }
    }
  }
  for (let i = 0; i < p.area; i++) {
    if (locked[i] !== 0) grid[i] = locked[i];
    else if (grid[i] === 0) grid[i] = EMPTY;
  }
  const costs = new Int32Array(p.lines.length);
  const badList = [];
  const badPos = new Int32Array(p.lines.length).fill(-1);
  let total = 0;
  const refreshLine = (li) => {
    const c = lineCost(p.lines[li], grid);
    total += c - costs[li];
    costs[li] = c;
    if (c > 0 && badPos[li] < 0) {
      badPos[li] = badList.length;
      badList.push(li);
    } else if (c === 0 && badPos[li] >= 0) {
      const at = badPos[li];
      const last = badList[badList.length - 1];
      badList[at] = last;
      badPos[last] = at;
      badList.pop();
      badPos[li] = -1;
    }
  };
  for (let li = 0; li < p.lines.length; li++) refreshLine(li);
  let best = Int8Array.from(grid);
  let bestTotal = total;
  let sinceImprove = 0;
  let steps = 0;
  const resetTo = (snapshot) => {
    grid.set(snapshot);
    total = 0;
    costs.fill(0);
    badList.length = 0;
    badPos.fill(-1);
    for (let i = 0; i < p.lines.length; i++) refreshLine(i);
  };
  // Near a solution single flips stall; try flipping pairs of cells
  // within a violated line and apply the best improving pair.
  const pairSweep = () => {
    let bestPair = null;
    let bestPairDelta = 0;
    for (const li of badList.slice()) {
      const line = p.lines[li];
      for (let a = 0; a < line.n; a++) {
        const cellA = line.cells[a];
        if (locked[cellA] !== 0) continue;
        for (let b = a + 1; b < line.n; b++) {
          const cellB = line.cells[b];
          if (locked[cellB] !== 0) continue;
          const affected = [Math.floor(cellA / p.w), p.h + (cellA % p.w),
            Math.floor(cellB / p.w), p.h + (cellB % p.w)];
          let before = 0;
          const seen = new Set();
          for (const x of affected) {
            if (!seen.has(x)) {
              seen.add(x);
              before += costs[x];
            }
          }
          grid[cellA] = grid[cellA] === FILLED ? EMPTY : FILLED;
          grid[cellB] = grid[cellB] === FILLED ? EMPTY : FILLED;
          let after = 0;
          for (const x of seen) after += lineCost(p.lines[x], grid);
          grid[cellA] = grid[cellA] === FILLED ? EMPTY : FILLED;
          grid[cellB] = grid[cellB] === FILLED ? EMPTY : FILLED;
          p.work += 4 * line.n;
          const delta = after - before;
          if (delta < bestPairDelta) {
            bestPairDelta = delta;
            bestPair = [cellA, cellB];
          }
        }
      }
      if (p.work > p.budget) break;
    }
    if (bestPair === null) return false;
    for (const cell of bestPair) {
      grid[cell] = grid[cell] === FILLED ? EMPTY : FILLED;
    }
    for (const cell of bestPair) {
      refreshLine(Math.floor(cell / p.w));
      refreshLine(p.h + (cell % p.w));
    }
    return true;
  };
  while (total > 0) {
    steps++;
    sinceImprove++;
    if ((steps & 127) === 0 && p.work > p.budget) break;
    const li = badList[Math.floor(rng() * badList.length)];
    const line = p.lines[li];
    p.work += 2 * line.n * line.n;
    let bestCell = -1;
    let bestDelta = Infinity;
    let ties = 0;
    for (let k = 0; k < line.n; k++) {
      const cell = line.cells[k];
      if (locked[cell] !== 0) continue;
      const perp = line.perp[k];
      const before = costs[li] + costs[perp];
      grid[cell] = grid[cell] === FILLED ? EMPTY : FILLED;
      const after = lineCost(line, grid) +
        lineCost(p.lines[perp], grid);
      grid[cell] = grid[cell] === FILLED ? EMPTY : FILLED;
      const delta = after - before;
      if (delta < bestDelta) {
        bestDelta = delta;
        bestCell = cell;
        ties = 1;
      } else if (delta === bestDelta && rng() < 1 / ++ties) {
        bestCell = cell;
      }
    }
    if (bestCell < 0) break;
    let cell = bestCell;
    if ((bestDelta > 0 && rng() < 0.15) ||
      (bestDelta === 0 && rng() < 0.05)) {
      // Random walk: flip a random unlocked cell of the line.
      for (let tries = 0; tries < 8; tries++) {
        const cand = line.cells[Math.floor(rng() * line.n)];
        if (locked[cand] === 0) {
          cell = cand;
          break;
        }
      }
    }
    grid[cell] = grid[cell] === FILLED ? EMPTY : FILLED;
    refreshLine(Math.floor(cell / p.w));
    refreshLine(p.h + (cell % p.w));
    if (total < bestTotal) {
      bestTotal = total;
      best = Int8Array.from(grid);
      sinceImprove = 0;
    } else if (sinceImprove > 300 && sinceImprove <= 1500 &&
      bestTotal <= 80) {
      resetTo(best);
      if (pairSweep()) {
        if (total < bestTotal) {
          bestTotal = total;
          best = Int8Array.from(grid);
        }
        sinceImprove = 0;
      } else {
        sinceImprove = 1501;
      }
    } else if (sinceImprove > 1500) {
      // Restart from the best grid with a random perturbation,
      // smaller when already close to a solution.
      resetTo(best);
      const flips = Math.max(3,
        Math.min(Math.floor(p.area * 0.02), bestTotal * 2));
      for (let f = 0; f < flips; f++) {
        const cand = Math.floor(rng() * p.area);
        if (locked[cand] === 0) {
          grid[cand] = grid[cand] === FILLED ? EMPTY : FILLED;
        }
      }
      resetTo(grid);
      sinceImprove = 0;
    }
  }
  p.localBest = best;
  p.localBestTotal = bestTotal;
  return total === 0 && verifyGrid(p, grid) ? grid : null;
}

// Exact repair of a near-solution: lock every cell outside the
// violated lines to the near-solution's value, free the rest, and
// let propagation plus probing search finish it.
function repairSearch(p, near, locked, belief, threshold) {
  if (near === null) return null;
  const free = new Uint8Array(p.area);
  let bad = 0;
  for (const line of p.lines) {
    if (lineCost(line, near) > 0) {
      bad++;
      for (const cell of line.cells) free[cell] = 1;
    }
  }
  if (belief) {
    for (let i = 0; i < p.area; i++) {
      if (Math.abs(belief[i]) < threshold) free[i] = 1;
    }
  }
  if (bad === 0) return verifyGrid(p, near) ? near : null;
  const grid = new Int8Array(p.area);
  let known = 0;
  for (let i = 0; i < p.area; i++) {
    if (locked[i] !== 0) {
      grid[i] = locked[i];
      known++;
    } else if (!free[i]) {
      grid[i] = near[i];
      known++;
    }
  }
  const gained = propagate(p, grid, p.lines.map((_, i) => i));
  if (gained < 0) return null;
  return search(p, grid, known + gained);
}

// Shared work pool across the set, so a harder final set cannot
// push the whole run past the wall even if every puzzle spends its
// full per-puzzle budget.  Reserves keep later puzzles funded.
let poolLeft = 900000000;
const EXPECTED_AREA = [500, 500, 750, 750, 2025, 2025,
  4225, 4225, 4225, 4225];

function solvePuzzle(text, index) {
  const p = makePuzzle(text);
  let reserve = 0;
  for (let i = index + 1; i < 10; i++) reserve += EXPECTED_AREA[i] * 25000;
  p.budget = Math.max(p.area * 2000,
    Math.min(p.area * 52000, poolLeft - reserve));
  const grid = new Int8Array(p.area);
  const all = p.lines.map((_, i) => i);
  let known = propagate(p, grid, all);
  if (known < 0) known = 0;
  let result = grid;
  try {
    let solved = null;
    if (known < p.area * 0.5) {
      const totalBudget = p.budget;
      let seed = 2166136261;
      for (const line of p.lines) {
        for (const len of line.clue) {
          seed = Math.imul(seed ^ len, 16777619);
        }
      }
      const runPhase = (cap, fn) => {
        p.budget = Math.min(totalBudget, cap);
        try {
          return fn();
        } catch (e) {
          if (e !== BUDGET) throw e;
          return null;
        } finally {
          p.budget = totalBudget;
        }
      };
      const attempts = [
        { scale: 1.0, damp: 0.5, fixFrac: 0.003, pertSeed: 0,
          iters0: 18, iters: 8 },
        { scale: 1.0, damp: 0.5, fixFrac: 0.005, pertSeed: seed,
          iters0: 25, iters: 12 },
        { scale: 1.0, damp: 0.6, fixFrac: 0.008, pertSeed: seed ^ 777,
          iters0: 25, iters: 12 },
        { scale: 1.3, damp: 0.6, fixFrac: 0.005, pertSeed: seed ^ 12345,
          iters0: 25, iters: 12 },
        { scale: 0.8, damp: 0.4, fixFrac: 0.003, pertSeed: seed ^ 67890,
          iters0: 25, iters: 12 },
      ];
      const bpDeadline = p.work + totalBudget * 0.72;
      const attemptCaps = [0.42, 0.22, 0.18, 0.1, 0.1];
      let globalBest = null;
      let globalBestBad = Infinity;
      let globalBestBelief = null;
      for (let ai = 0; ai < attempts.length; ai++) {
        const opts = attempts[ai];
        if (p.work >= bpDeadline) break;
        solved = runPhase(Math.min(bpDeadline,
          p.work + totalBudget * attemptCaps[ai]),
          () => bpSolve(p, grid, known, opts));
        if (p.bpBest !== null && p.bpBestBad < globalBestBad) {
          globalBestBad = p.bpBestBad;
          globalBest = p.bpBest;
          globalBestBelief = p.bpBestBelief;
        }
        if (solved !== null) break;
        if (p.bpFixedKnown > p.area * 0.75) {
          solved = runPhase(p.work + totalBudget * 0.08,
            () => search(p, Int8Array.from(p.bpFixed), p.bpFixedKnown));
          if (solved !== null) break;
        }
      }
      if (solved === null) {
        solved = runPhase(p.work + totalBudget * 0.06,
          () => repairSearch(p, globalBest, grid, globalBestBelief, 1.0));
      }
      if (solved === null) {
        solved = runPhase(p.work + totalBudget * 0.06,
          () => repairSearch(p, globalBest, grid, globalBestBelief, 2.5));
      }
      if (solved === null) {
        solved = runPhase(p.work + totalBudget * 0.12,
          () => localSearch(p, globalBest, grid, seed));
      }
      if (solved === null && p.localBest) {
        solved = runPhase(p.work + totalBudget * 0.08,
          () => repairSearch(p, p.localBest, grid, globalBestBelief, 2.0));
      }
      if (solved === null) {
        solved = runPhase(totalBudget,
          () => localSearch(p, p.localBest || globalBest, grid,
            seed ^ 0x9e3779b9));
      }
    } else {
      solved = search(p, Int8Array.from(grid), known);
    }
    if (solved !== null) result = solved;
  } catch (e) {
    if (e !== BUDGET) throw e;
  }
  let out = "";
  for (let y = 0; y < p.h; y++) {
    for (let x = 0; x < p.w; x++) {
      out += result[y * p.w + x] === FILLED ? "#" : ".";
    }
    out += "\n";
  }
  poolLeft -= p.work;
  return out;
}

for (let i = 1; i <= 10; i++) {
  const id = "i" + String(i).padStart(3, "0");
  let answer;
  try {
    const text = readFileSync("/input/" + id + "/puzzle.txt", "utf8");
    answer = solvePuzzle(text, i - 1);
  } catch (e) {
    // Keep every instance answered in format even on a surprise:
    // re-read the size and emit an empty grid of that shape.
    try {
      const text = readFileSync("/input/" + id + "/puzzle.txt", "utf8");
      const [w, h] = text.trim().split("\n")[0].split(/\s+/).map(Number);
      answer = (".".repeat(w) + "\n").repeat(h);
    } catch {
      answer = ".\n";
    }
  }
  mkdirSync("/output/" + id, { recursive: true });
  writeFileSync("/output/" + id + "/solution.txt", answer);
}
