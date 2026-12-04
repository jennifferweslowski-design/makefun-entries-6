// Spark Ladder: climb from a start word to a target word, changing
// exactly one letter per step. The spark letter is the twist: changing
// INTO the spark letter earns a streak bonus, then a new spark lights.
"use strict";

const PUZZLES = [
  { start: "CAT", target: "DOG", par: 3, theme: "A pet becomes another pet" },
  { start: "LEAD", target: "GOLD", par: 3, theme: "Alchemy, one letter at a time" },
  { start: "COLD", target: "WARM", par: 4, theme: "Turn the weather around" },
  { start: "HEAD", target: "TAIL", par: 5, theme: "From one end to the other" },
  { start: "HEART", target: "BREAD", par: 3, theme: "The final climb" },
];
const ROUND_SECONDS = 90;
const HINT_COST = 40;

const dictionaries = {};
for (const length of Object.keys(WORD_LISTS)) {
  dictionaries[length] = new Set(WORD_LISTS[length].map((word) => word.toUpperCase()));
}

const state = {
  round: 0,
  score: 0,
  streak: 0,
  bestStreak: 0,
  current: "",
  history: [],
  moves: 0,
  spark: "A",
  secondsLeft: ROUND_SECONDS,
  timerId: null,
  playing: false,
  roundsWon: 0,
};

const els = {
  round: document.getElementById("hud-round"),
  score: document.getElementById("hud-score"),
  streak: document.getElementById("hud-streak"),
  time: document.getElementById("hud-time"),
  targetTiles: document.getElementById("target-tiles"),
  parLabel: document.getElementById("par-label"),
  ladder: document.getElementById("ladder"),
  feedback: document.getElementById("feedback"),
  form: document.getElementById("entry-form"),
  input: document.getElementById("word-input"),
  hint: document.getElementById("hint-button"),
  skip: document.getElementById("skip-button"),
  sparkTile: document.getElementById("spark-tile"),
  distance: document.getElementById("distance-label"),
  overlay: document.getElementById("overlay"),
  overlayKicker: document.getElementById("overlay-kicker"),
  overlayTitle: document.getElementById("overlay-title"),
  overlayBody: document.getElementById("overlay-body"),
  overlayStats: document.getElementById("overlay-stats"),
  overlayButton: document.getElementById("overlay-button"),
};

function puzzle() {
  return PUZZLES[state.round];
}

function changedIndex(from, to) {
  let found = -1;
  let count = 0;
  for (let i = 0; i < from.length; i++) {
    if (from[i] !== to[i]) {
      found = i;
      count++;
    }
  }
  return count === 1 ? found : -count;
}

function neighbors(word) {
  const dict = dictionaries[word.length];
  const result = [];
  for (const candidate of dict) {
    if (changedIndex(word, candidate) >= 0) result.push(candidate);
  }
  return result;
}

// Breadth-first search over the dictionary: the shortest ladder home.
function shortestPath(from, to) {
  if (from === to) return [from];
  const seen = new Map([[from, null]]);
  let frontier = [from];
  while (frontier.length > 0) {
    const next = [];
    for (const word of frontier) {
      for (const candidate of neighbors(word)) {
        if (seen.has(candidate)) continue;
        seen.set(candidate, word);
        if (candidate === to) {
          const path = [candidate];
          let cursor = word;
          while (cursor !== null) {
            path.unshift(cursor);
            cursor = seen.get(cursor);
          }
          return path;
        }
        next.push(candidate);
      }
    }
    frontier = next;
  }
  return null;
}

function pickSpark() {
  // Prefer a spark that a real next step can actually use, so the bonus
  // is always earnable; fall back to any letter of the target.
  const options = [];
  for (const candidate of neighbors(state.current)) {
    if (state.history.includes(candidate)) continue;
    const index = changedIndex(state.current, candidate);
    options.push(candidate[index]);
  }
  // Prefer a spark that also appears in the target word: it reads as a
  // hint about where the ladder is heading, not just a random letter.
  const targetLetters = options.filter((letter) => puzzle().target.includes(letter));
  const pool = targetLetters.length > 0 ? targetLetters
    : options.length > 0 ? options : puzzle().target.split("");
  state.spark = pool[Math.floor(Math.random() * pool.length)];
  els.sparkTile.textContent = state.spark;
}

function tilesFor(word, changedAt, extraClass) {
  const wrap = document.createElement("div");
  wrap.className = "tiles";
  word.split("").forEach((letter, index) => {
    const tile = document.createElement("div");
    tile.className = "tile" + (extraClass ? " " + extraClass : "");
    if (index === changedAt) tile.classList.add("changed");
    tile.textContent = letter;
    wrap.appendChild(tile);
  });
  return wrap;
}

function renderLadder() {
  els.ladder.innerHTML = "";
  state.history.forEach((word, step) => {
    const rung = document.createElement("div");
    rung.className = "rung";
    const previous = step === 0 ? null : state.history[step - 1];
    const changedAt = previous ? changedIndex(previous, word) : -1;
    const isCurrent = step === state.history.length - 1;
    const tiles = tilesFor(word, changedAt, isCurrent ? "current" : step === 0 ? "start" : "");
    if (isCurrent) {
      tiles.querySelectorAll(".tile").forEach((tile, index) => {
        tile.title = "Click to change this letter";
        tile.addEventListener("click", () => selectLetter(index));
      });
    }
    rung.appendChild(tiles);
    const note = document.createElement("span");
    note.className = "rung-note";
    if (step === 0) note.textContent = "start · " + puzzle().theme;
    else if (word === puzzle().target) note.textContent = "target reached!";
    else note.textContent = "step " + step;
    rung.appendChild(note);
    els.ladder.appendChild(rung);
  });
}

function selectLetter(index) {
  els.input.value = state.current;
  els.input.focus();
  els.input.setSelectionRange(index, index + 1);
  setFeedback("Now type the new letter for position " + (index + 1) + ", then press Enter.", "info");
}

function setFeedback(message, kind) {
  els.feedback.textContent = message;
  els.feedback.className = "feedback feedback-" + kind;
}

function renderHud() {
  els.round.textContent = (state.round + 1) + " / " + PUZZLES.length;
  els.score.textContent = state.score;
  els.streak.textContent = "×" + state.streak;
  const minutes = Math.floor(state.secondsLeft / 60);
  const seconds = String(state.secondsLeft % 60).padStart(2, "0");
  els.time.textContent = minutes + ":" + seconds;
  els.time.classList.toggle("danger", state.secondsLeft <= 15 && state.playing);
  const path = shortestPath(state.current, puzzle().target);
  els.distance.textContent = path
    ? "Shortest ladder home: " + (path.length - 1) + " more step" + (path.length === 2 ? "" : "s")
    : "";
}

function startRound(round) {
  state.round = round;
  state.current = puzzle().start;
  state.history = [puzzle().start];
  state.moves = 0;
  state.secondsLeft = ROUND_SECONDS;
  state.playing = true;
  els.targetTiles.innerHTML = "";
  els.targetTiles.appendChild(tilesFor(puzzle().target, -1, ""));
  els.parLabel.textContent = "Par " + puzzle().par + " moves";
  els.input.value = "";
  els.input.maxLength = puzzle().target.length;
  els.input.placeholder = puzzle().target.length + "-letter word…";
  pickSpark();
  renderLadder();
  renderHud();
  setFeedback(
    "Round " + (round + 1) + ": turn " + puzzle().start + " into " + puzzle().target +
      ". Change one letter — aim for the spark " + state.spark + " for a bonus!",
    "info"
  );
  clearInterval(state.timerId);
  state.timerId = setInterval(tick, 1000);
  els.input.focus();
}

function tick() {
  if (!state.playing) return;
  state.secondsLeft--;
  if (state.secondsLeft <= 0) {
    state.secondsLeft = 0;
    renderHud();
    endRound(false, "Time ran out on the ladder.");
    return;
  }
  renderHud();
}

function rejectStep(message) {
  setFeedback(message, "bad");
  els.ladder.classList.remove("shake");
  void els.ladder.offsetWidth;
  els.ladder.classList.add("shake");
  els.input.select();
}

function submitWord(raw) {
  if (!state.playing) return;
  const word = raw.trim().toUpperCase();
  const target = puzzle().target;
  if (word.length !== target.length) {
    rejectStep("Steps keep the same length: type a " + target.length + "-letter word.");
    return;
  }
  if (!/^[A-Z]+$/.test(word)) {
    rejectStep("Letters only, please — no spaces or symbols on the ladder.");
    return;
  }
  if (word === state.current) {
    rejectStep("That is the word you are standing on. Change one letter.");
    return;
  }
  const index = changedIndex(state.current, word);
  if (index < 0) {
    rejectStep(
      "One letter at a time: " + word + " changes " + Math.abs(index) +
        " letters from " + state.current + "."
    );
    return;
  }
  if (!dictionaries[word.length].has(word)) {
    rejectStep(word + " is not in the ladder dictionary. Try a common English word.");
    return;
  }
  if (state.history.includes(word)) {
    rejectStep("You already stood on " + word + ". The ladder never revisits a rung.");
    return;
  }

  const oldSpark = state.spark;
  const hitSpark = word[index] === oldSpark;
  state.moves++;
  state.current = word;
  state.history.push(word);
  let gained = 100;
  if (hitSpark) {
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    gained += 50 * state.streak;
  } else {
    state.streak = 0;
  }
  state.score += gained;
  els.input.value = "";
  pickSpark();
  renderLadder();
  renderHud();

  if (word === target) {
    endRound(true, "");
    return;
  }
  setFeedback(
    hitSpark
      ? "Spark hit! " + word + " earns +" + gained + " and your streak is ×" + state.streak +
          ". Next spark: " + state.spark + "."
      : "Good step: " + state.history[state.history.length - 2] + " → " + word +
          " (+" + gained + "). No spark bonus — it wanted " + oldSpark +
          ". Next spark: " + state.spark + ".",
    hitSpark ? "good" : "info"
  );
  els.input.focus();
}

function useHint() {
  if (!state.playing) return;
  const path = shortestPath(state.current, puzzle().target);
  if (!path || path.length < 2) {
    setFeedback("No hint available from here — try a different rung.", "bad");
    return;
  }
  state.score = Math.max(0, state.score - HINT_COST);
  els.input.value = path[1];
  renderHud();
  setFeedback(
    "Hint (−" + HINT_COST + "): " + path[1] + " is on a shortest ladder home. Press Enter to climb.",
    "info"
  );
  els.input.focus();
}

function endRound(won, reason) {
  state.playing = false;
  clearInterval(state.timerId);
  let bonus = 0;
  if (won) {
    state.roundsWon++;
    bonus = state.secondsLeft * 2;
    if (state.moves <= puzzle().par) bonus += 150;
    state.score += bonus;
  }
  renderHud();
  const last = state.round === PUZZLES.length - 1;
  els.overlayKicker.textContent = won ? "Round complete" : "Round over";
  els.overlayTitle.textContent = won
    ? "You reached " + puzzle().target + "!"
    : "The ladder wins this one";
  els.overlayBody.textContent = won
    ? "You climbed " + puzzle().start + " → " + puzzle().target + " in " + state.moves +
        " moves (par " + puzzle().par + ")." +
        (bonus > 0 ? " Finish bonus: +" + bonus + " for speed" +
          (state.moves <= puzzle().par ? " and beating par." : ".") : "")
    : reason + " " + puzzle().start + " never became " + puzzle().target + " this time.";
  els.overlayStats.innerHTML = "";
  const stats = [
    "Score " + state.score,
    "Rounds won " + state.roundsWon + " / " + PUZZLES.length,
    "Best spark streak ×" + state.bestStreak,
  ];
  for (const text of stats) {
    const cell = document.createElement("div");
    cell.textContent = text;
    els.overlayStats.appendChild(cell);
  }
  els.overlayButton.textContent = last ? "See final result →" : "Next round →";
  els.overlay.classList.remove("hidden");
  els.overlayButton.focus();
}

function showFinal() {
  const grade =
    state.roundsWon === PUZZLES.length ? "Ladder Legend" :
    state.roundsWon >= 4 ? "Spark Chaser" :
    state.roundsWon >= 2 ? "Rung Runner" : "First Steps";
  els.overlayKicker.textContent = "Game over";
  els.overlayTitle.textContent = grade + "!";
  els.overlayBody.textContent =
    "You won " + state.roundsWon + " of " + PUZZLES.length +
    " rounds with a best spark streak of ×" + state.bestStreak +
    ". Play again and chase the spark on every step.";
  els.overlayButton.textContent = "Play again ↺";
  els.overlay.classList.remove("hidden");
  els.overlayButton.focus();
}

els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitWord(els.input.value);
});
els.hint.addEventListener("click", useHint);
els.skip.addEventListener("click", () => {
  if (state.playing) endRound(false, "You stepped off the ladder.");
});
els.overlayButton.addEventListener("click", () => {
  els.overlay.classList.add("hidden");
  if (state.round >= PUZZLES.length - 1 && !state.playing && els.overlayKicker.textContent === "Game over") {
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.roundsWon = 0;
    startRound(0);
  } else if (state.round >= PUZZLES.length - 1) {
    showFinal();
  } else {
    startRound(state.round + 1);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    els.input.value = "";
    els.input.focus();
  }
  if (event.key === "?" && document.activeElement !== els.input) useHint();
});

startRound(0);
