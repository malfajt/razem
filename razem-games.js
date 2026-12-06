// ===== 🎲 Gry: kółko i krzyżyk, połącz 4, statki, warcaby =====
// Gracz 0 = osoba, która zaprosiła do gry (zaczyna). Obie strony liczą stan tak samo.
const Games = {
  g: null,
  NAMES: { ttt: "Kółko i krzyżyk", c4: "Połącz 4", ships: "Statki", checkers: "Warcaby" },

  invite(kind) {
    Net.send({ type: "game-new", kind });
    this.begin(kind, true);
  },
  begin(kind, iStart) {
    this.g = { kind, me: iStart ? 0 : 1, turn: 0, over: false, winner: null, ...this.impl[kind].init() };
    $$(".gamePick button").forEach((b) => b.classList.toggle("on", b.dataset.game === kind));
    this.render();
  },
  pname(p) { return p === this.g.me ? App.me : App.partner; },
  myTurn() { return this.g && !this.g.over && this.g.turn === this.g.me; },
  commit(mv) { // ruch lokalny: zastosuj i wyślij
    const g = this.g, I = this.impl[g.kind];
    if (!this.myTurn() || !I.legal(g, mv, g.me)) return;
    I.apply(g, mv, g.me);
    Net.send({ type: "game-move", kind: g.kind, mv });
    this.render();
  },
  remote(m) {
    const g = this.g;
    if (!g || g.kind !== m.kind || !m.mv) return;
    const I = this.impl[g.kind];
    if (I.remote) I.remote(g, m.mv);
    else if (!g.over && g.turn !== g.me && I.legal(g, m.mv, 1 - g.me)) I.apply(g, m.mv, 1 - g.me);
    this.render();
  },
  finish(winner) {
    const g = this.g;
    g.over = true; g.winner = winner;
  },

  render() {
    const g = this.g, area = $("#gameArea"), info = $("#gameInfo");
    if (!g) { area.replaceChildren(); return; }
    area.replaceChildren(...[].concat(this.impl[g.kind].render(g)));
    let txt;
    if (g.over) txt = g.winner == null ? "🤝 Remis!" : g.winner === g.me ? "🎉 Wygrałeś/aś!" : `🏆 Wygrywa ${App.partner}!`;
    else txt = this.impl[g.kind].status?.(g) || (this.myTurn() ? "👉 Twój ruch" : `⏳ Ruch: ${App.partner}`);
    info.replaceChildren(`${this.NAMES[g.kind]} · ${txt} `);
    if (g.over) info.append(h("button", { class: "small", onclick: () => this.invite(g.kind) }, "🔁 Jeszcze raz"));
  },

  impl: {},

  init() {
    $$(".gamePick button").forEach((b) => (b.onclick = () => {
      if (this.g && !this.g.over && !confirm("Przerwać obecną grę i zacząć nową?")) return;
      this.invite(b.dataset.game);
    }));
    App.on("game-new", (m) => {
      if (!this.impl[m.kind]) return;
      UI.toast(`🎲 ${App.partner} zaprasza do gry: ${this.NAMES[m.kind]}`);
      Tabs.show("games");
      this.begin(m.kind, false);
    });
    App.on("game-move", (m) => this.remote(m));
  },
};

// ---------- ❌⭕ kółko i krzyżyk ----------
Games.impl.ttt = {
  LINES: [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]],
  init() { return { b: Array(9).fill(null) }; },
  legal(g, mv) { return Number.isInteger(mv.i) && mv.i >= 0 && mv.i < 9 && g.b[mv.i] == null; },
  apply(g, mv, p) {
    g.b[mv.i] = p;
    if (this.LINES.some((l) => l.every((i) => g.b[i] === p))) return Games.finish(p);
    if (g.b.every((x) => x != null)) return Games.finish(null);
    g.turn = 1 - p;
  },
  render(g) {
    return h("div", { class: "grid ttt" }, ...g.b.map((v, i) => h("div", {
      class: "cell", onclick: () => Games.commit({ i }),
    }, v == null ? "" : v === 0 ? icon("close", "x") : icon("o", "o"))));
  },
};

// ---------- 🔴🟡 połącz 4 ----------
Games.impl.c4 = {
  R: 6, C: 7,
  init() { return { b: Array.from({ length: 6 }, () => Array(7).fill(null)), win: [] }; },
  legal(g, mv) { return Number.isInteger(mv.c) && mv.c >= 0 && mv.c < 7 && g.b[0][mv.c] == null; },
  apply(g, mv, p) {
    let r = this.R - 1;
    while (g.b[r][mv.c] != null) r--;
    g.b[r][mv.c] = p;
    for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const cells = [[r, mv.c]];
      for (const s of [1, -1]) {
        let rr = r + dr * s, cc = mv.c + dc * s;
        while (rr >= 0 && rr < this.R && cc >= 0 && cc < this.C && g.b[rr][cc] === p) { cells.push([rr, cc]); rr += dr * s; cc += dc * s; }
      }
      if (cells.length >= 4) { g.win = cells; return Games.finish(p); }
    }
    if (g.b[0].every((x) => x != null)) return Games.finish(null);
    g.turn = 1 - p;
  },
  render(g) {
    const win = new Set(g.win.map(([r, c]) => r + "," + c));
    const cells = [];
    for (let r = 0; r < this.R; r++) for (let c = 0; c < this.C; c++) {
      const v = g.b[r][c];
      cells.push(h("div", { class: `cell${v != null ? " p" + v : ""}${win.has(r + "," + c) ? " win" : ""}`, onclick: () => Games.commit({ c }) }));
    }
    return [h("div", { class: "grid c4" }, ...cells),
      h("div", { class: "hint", style: "width:100%;text-align:center" }, `Ty grasz: ${g.me === 0 ? "🔴" : "🟡"}`)];
  },
};

// ---------- 🚢 statki ----------
Games.impl.ships = {
  N: 10, FLEET: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1],
  init() {
    return { phase: "place", ready: [false, false], fleet: this.randomFleet(),
      mine: Array.from({ length: 10 }, () => Array(10).fill(null)),   // co trafiła druga osoba u mnie: 'h' / 'm'
      enemy: Array.from({ length: 10 }, () => Array(10).fill(null)),  // moje strzały: 'h' / 'm' / 's'
      pending: false };
  },
  randomFleet() {
    const N = this.N;
    for (let attempt = 0; attempt < 200; attempt++) {
      const occ = Array.from({ length: N }, () => Array(N).fill(false));
      const ships = [];
      let ok = true;
      for (const len of this.FLEET) {
        let placed = false;
        for (let t = 0; t < 300 && !placed; t++) {
          const hor = Math.random() < 0.5;
          const r = Math.floor(Math.random() * (hor ? N : N - len + 1));
          const c = Math.floor(Math.random() * (hor ? N - len + 1 : N));
          const cells = Array.from({ length: len }, (_, i) => (hor ? [r, c + i] : [r + i, c]));
          // statki nie mogą się stykać, nawet rogami
          const free = cells.every(([rr, cc]) => {
            for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
              const x = rr + a, y = cc + b;
              if (x >= 0 && x < N && y >= 0 && y < N && occ[x][y]) return false;
            }
            return true;
          });
          if (free) { cells.forEach(([x, y]) => (occ[x][y] = true)); ships.push({ cells, hits: 0 }); placed = true; }
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return ships;
    }
    return [];
  },
  shipAt(g, r, c) { return g.fleet.findIndex((s) => s.cells.some(([x, y]) => x === r && y === c)); },
  legal() { return false; },
  status(g) {
    if (g.phase === "place") return g.ready[g.me] ? `⏳ Czekam, aż ${App.partner} rozstawi statki` : "Rozstaw statki i kliknij „Gotowe”";
    return Games.myTurn() ? "🎯 Strzelaj!" : `⏳ Strzela ${App.partner}`;
  },
  setReady(g, p) {
    g.ready[p] = true;
    if (g.ready[0] && g.ready[1]) { g.phase = "play"; g.turn = 0; }
  },
  shoot(r, c) {
    const g = Games.g;
    if (g.phase !== "play" || !Games.myTurn() || g.pending || g.enemy[r][c]) return;
    g.pending = true;
    Net.send({ type: "game-move", kind: "ships", mv: { t: "shot", r, c } });
    Games.render();
  },
  remote(g, mv) {
    const other = 1 - g.me, N = this.N;
    const inb = (r, c) => Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < N && c >= 0 && c < N;
    if (mv.t === "ready") return this.setReady(g, other);
    if (mv.t === "shot" && g.phase === "play" && g.turn === other && inb(mv.r, mv.c)) {
      const i = this.shipAt(g, mv.r, mv.c);
      const already = g.mine[mv.r][mv.c];
      let res = { t: "res", r: mv.r, c: mv.c, hit: i >= 0, sunk: null, lost: false };
      if (!already) {
        g.mine[mv.r][mv.c] = i >= 0 ? "h" : "m";
        if (i >= 0) {
          const s = g.fleet[i];
          s.hits++;
          if (s.hits === s.cells.length) res.sunk = s.cells;
          res.lost = g.fleet.every((x) => x.hits === x.cells.length);
        }
      }
      Net.send({ type: "game-move", kind: "ships", mv: res });
      if (res.lost) Games.finish(other);
      else if (!res.hit) g.turn = g.me;
      return;
    }
    if (mv.t === "res" && g.pending && inb(mv.r, mv.c)) {
      g.pending = false;
      g.enemy[mv.r][mv.c] = mv.hit ? "h" : "m";
      if (Array.isArray(mv.sunk)) {
        for (const [r, c] of mv.sunk) {
          if (!inb(r, c)) continue;
          g.enemy[r][c] = "s";
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) // wokół zatopionego na pewno pusto
            if (inb(r + a, c + b) && !g.enemy[r + a][c + b]) g.enemy[r + a][c + b] = "m";
        }
        UI.toast("💥 Zatopiony!");
      }
      if (mv.lost) Games.finish(g.me);
      else if (!mv.hit) g.turn = 1 - g.me;
    }
  },
  board(g, own) {
    const cells = [];
    for (let r = 0; r < this.N; r++) for (let c = 0; c < this.N; c++) {
      let cls = "cell", txt = "";
      if (own) {
        const ship = this.shipAt(g, r, c) >= 0, st = g.mine[r][c];
        if (ship) cls += " ship";
        if (st === "h") { cls += this.isSunkCell(g, r, c) ? " sunk" : " hit"; txt = "💥"; }
        if (st === "m") cls += " miss";
      } else {
        const st = g.enemy[r][c];
        if (st === "h") { cls += " hit"; txt = "💥"; }
        if (st === "s") { cls += " sunk"; txt = "🔥"; }
        if (st === "m") cls += " miss";
      }
      cells.push(h("div", { class: cls, onclick: own ? null : () => this.shoot(r, c) }, txt));
    }
    return h("div", { class: "grid ships" + (own ? "" : " target") }, ...cells);
  },
  isSunkCell(g, r, c) { const s = g.fleet[this.shipAt(g, r, c)]; return s && s.hits === s.cells.length; },
  render(g) {
    const mine = h("div", {}, h("div", { class: "boardTitle" }, "Twoja flota"), this.board(g, true));
    if (g.phase === "place") {
      return [mine, h("div", { class: "side", style: "justify-content:center;display:flex;flex-direction:column;gap:8px" },
        h("button", { class: "ghost", disabled: g.ready[g.me], onclick: () => { g.fleet = this.randomFleet(); Games.render(); } }, "🔀 Losuj ułożenie"),
        h("button", { disabled: g.ready[g.me], onclick: () => {
          Net.send({ type: "game-move", kind: "ships", mv: { t: "ready" } });
          this.setReady(g, g.me); Games.render();
        } }, "✅ Gotowe"),
        h("div", { class: "hint" }, "Flota: 1×4, 2×3, 3×2, 4×1. Po trafieniu strzelasz jeszcze raz."))];
    }
    return [h("div", {}, h("div", { class: "boardTitle" }, `Plansza ${App.partner} – tu strzelasz`), this.board(g, false)), mine];
  },
};

// ---------- ⚫⚪ warcaby ----------
// Uproszczone zasady polskie na planszy 8×8: bicie obowiązkowe (także do tyłu), wielokrotne bicie,
// damka rusza się i bije o jedno pole w każdym kierunku.
Games.impl.checkers = {
  init() {
    const b = Array.from({ length: 8 }, () => Array(8).fill(null));
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r < 3) b[r][c] = { p: 1, k: false };
      if (r > 4) b[r][c] = { p: 0, k: false };
    }
    return { b, chain: null, sel: null };
  },
  inb(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; },
  caps(g, r, c) {
    const pc = g.b[r][c], out = [];
    if (!pc) return out;
    for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const mr = r + dr, mc = c + dc, tr = r + 2 * dr, tc = c + 2 * dc;
      if (this.inb(tr, tc) && g.b[mr][mc] && g.b[mr][mc].p !== pc.p && !g.b[tr][tc]) out.push([tr, tc]);
    }
    return out;
  },
  steps(g, r, c) {
    const pc = g.b[r][c], out = [];
    const dirs = pc.k ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : pc.p === 0 ? [[-1, 1], [-1, -1]] : [[1, 1], [1, -1]];
    for (const [dr, dc] of dirs) if (this.inb(r + dr, c + dc) && !g.b[r + dr][c + dc]) out.push([r + dr, c + dc]);
    return out;
  },
  // wszystkie dozwolone ruchy gracza p: [{from:[r,c], to:[r,c]}]
  moves(g, p) {
    if (g.chain) return this.caps(g, ...g.chain).map((to) => ({ from: g.chain, to }));
    const caps = [], steps = [];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (!g.b[r][c] || g.b[r][c].p !== p) continue;
      this.caps(g, r, c).forEach((to) => caps.push({ from: [r, c], to }));
      this.steps(g, r, c).forEach((to) => steps.push({ from: [r, c], to }));
    }
    return caps.length ? caps : steps;
  },
  same(a, b) { return a[0] === b[0] && a[1] === b[1]; },
  legal(g, mv, p) {
    if (!mv || !Array.isArray(mv.from) || !Array.isArray(mv.to)) return false;
    return this.moves(g, p).some((m) => this.same(m.from, mv.from) && this.same(m.to, mv.to));
  },
  apply(g, mv, p) {
    const [fr, fc] = mv.from, [tr, tc] = mv.to;
    const pc = g.b[fr][fc];
    g.b[tr][tc] = pc; g.b[fr][fc] = null;
    const jumped = Math.abs(tr - fr) === 2;
    if (jumped) g.b[(fr + tr) / 2][(fc + tc) / 2] = null;
    let promoted = false;
    if (!pc.k && ((p === 0 && tr === 0) || (p === 1 && tr === 7))) { pc.k = true; promoted = true; }
    g.sel = null;
    if (jumped && !promoted && this.caps(g, tr, tc).length) { g.chain = [tr, tc]; return; } // bije dalej
    g.chain = null;
    g.turn = 1 - p;
    if (!this.moves(g, g.turn).length) Games.finish(p);
  },
  status(g) {
    if (Games.myTurn()) return g.chain ? "👉 Bij dalej tym samym pionkiem!" : "👉 Twój ruch (bicie jest obowiązkowe)";
    return `⏳ Ruch: ${App.partner}`;
  },
  click(r, c) {
    const g = Games.g;
    if (!Games.myTurn()) return;
    const mv = this.moves(g, g.me);
    if (g.sel && mv.some((m) => this.same(m.from, g.sel) && this.same(m.to, [r, c]))) {
      return Games.commit({ from: g.sel, to: [r, c] });
    }
    g.sel = mv.some((m) => this.same(m.from, [r, c])) ? [r, c] : null;
    Games.render();
  },
  render(g) {
    const flip = g.me === 1; // każdy widzi swoje pionki na dole
    const targets = g.sel ? this.moves(g, g.me).filter((m) => this.same(m.from, g.sel)).map((m) => m.to.join(",")) : [];
    const cells = [];
    for (let vr = 0; vr < 8; vr++) for (let vc = 0; vc < 8; vc++) {
      const r = flip ? 7 - vr : vr, c = flip ? 7 - vc : vc;
      const pc = g.b[r][c];
      let cls = "cell" + ((r + c) % 2 === 1 ? " dark" : "");
      if (g.sel && this.same(g.sel, [r, c])) cls += " sel";
      if (targets.includes(r + "," + c)) cls += " tgt";
      cells.push(h("div", { class: cls, onclick: () => this.click(r, c) },
        pc ? h("div", { class: "piece p" + pc.p }, pc.k ? "👑" : "") : ""));
    }
    return [h("div", { class: "grid checkers" }, ...cells),
      h("div", { class: "hint", style: "width:100%;text-align:center" }, `Grasz: ${g.me === 0 ? "⚪ jasnymi (zaczynasz)" : "⚫ ciemnymi"}`)];
  },
};
