// ===== 🎨 Kalambury =====
const Draw = {
  ROUND_S: 120,
  COLORS: ["#111111", "#e2453b", "#f59e0b", "#16a34a", "#2563eb", "#9333ea", "#ec4899", "#8b5a2b", "#ffffff"],
  color: "#111111", size: 9,
  round: null,        // { drawer, word?, len, start }
  scores: {},
  drawing: false, stroke: null, buf: [], flushTimer: null, timer: null,
  ctx: null,

  norm(s) { return (s || "").toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, ""); },
  amDrawer() { return this.round && this.round.drawer === App.meId; },
  mask(word) { return word.split("").map((c) => (c === " " ? "  " : "_")).join(" "); },

  // ----- rysowanie na płótnie -----
  line(pts, c, s) {
    const ctx = this.ctx, W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.strokeStyle = c; ctx.lineWidth = s; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * W, y * H) : ctx.moveTo(x * W, y * H)));
    if (pts.length === 1) ctx.lineTo(pts[0][0] * W + 0.1, pts[0][1] * H);
    ctx.stroke();
  },
  clear() { const c = this.ctx.canvas; this.ctx.fillStyle = "#fff"; this.ctx.fillRect(0, 0, c.width, c.height); },

  pos(e) {
    const r = this.ctx.canvas.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000, Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000];
  },
  down(e) {
    if (!this.amDrawer()) return;
    e.preventDefault();
    this.ctx.canvas.setPointerCapture(e.pointerId);
    this.drawing = true;
    const p = this.pos(e);
    this.stroke = { sid: rid(5), c: this.color, s: this.size, last: p };
    this.buf = [p];
    this.line([p], this.color, this.size);
  },
  move(e) {
    if (!this.drawing) return;
    const p = this.pos(e);
    this.line([this.stroke.last, p], this.stroke.c, this.stroke.s);
    this.stroke.last = p;
    this.buf.push(p);
    // przy połączeniu bezpośrednim wysyłaj na bieżąco, inaczej całą kreskę na końcu
    if (Net.p2p && !this.flushTimer) this.flushTimer = setTimeout(() => this.flush(), 40);
  },
  up() {
    if (!this.drawing) return;
    this.drawing = false;
    this.flush();
  },
  flush() {
    clearTimeout(this.flushTimer); this.flushTimer = null;
    if (!this.stroke || !this.buf.length) return;
    Net.send({ type: "draw-seg", c: this.stroke.c, s: this.stroke.s, pts: this.buf });
    this.buf = [this.buf[this.buf.length - 1]]; // ciągłość z następnym kawałkiem
  },

  // ----- rundy -----
  pickWord() { return WORDS[Math.floor(Math.random() * WORDS.length)]; },
  start() {
    if (this.round && !this.round.over) return;
    const word = this.pickWord();
    this.round = { drawer: App.meId, word, len: word.length, start: Date.now() };
    this.clear();
    $("#guesses").replaceChildren();
    Net.send({ type: "draw-start", mask: this.mask(word) });
    this.ui();
    this.tick();
  },
  skip() {
    if (!this.amDrawer() || this.round.over) return;
    this.round.word = this.pickWord();
    this.clear();
    Net.send({ type: "draw-start", mask: this.mask(this.round.word), again: true });
    this.ui();
  },
  end(winner, word, reason) {
    if (!this.round || this.round.over) return;
    this.round.over = true;
    clearInterval(this.timer);
    if (winner) {
      this.scores[winner] = (this.scores[winner] || 0) + 1;
      this.scores[this.round.drawer] = (this.scores[this.round.drawer] || 0) + 1;
    }
    this.round.word = word;
    this.ui();
    const title = !winner ? reason || "Koniec czasu!" : winner === App.meId ? "Brawo, zgadłeś/aś!" : `${App.partner} zgadł(a)!`;
    UI.modal(
      h("div", { style: "font-size:56px" }, winner ? "🎉" : "⏰"),
      h("h2", {}, title),
      h("div", { style: "font-size:24px;margin:8px 0 16px" }, "Hasło: ", h("b", { style: "color:var(--pink2)" }, word)),
      h("div", { class: "row", style: "justify-content:center" },
        h("button", { onclick: () => { UI.closeModal(); this.start(); } }, "✏️ Teraz ja rysuję"),
        h("button", { class: "ghost", onclick: () => UI.closeModal() }, "Zamknij")),
    );
  },
  tick() {
    clearInterval(this.timer);
    const upd = () => {
      if (!this.round || this.round.over) return;
      const left = Math.max(0, this.ROUND_S - Math.floor((Date.now() - this.round.start) / 1000));
      $("#drawTimer").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      if (left === 0 && this.amDrawer()) {
        Net.send({ type: "draw-reveal", word: this.round.word });
        this.end(null, this.round.word);
      }
    };
    upd();
    this.timer = setInterval(upd, 500);
  },
  guess() {
    const inp = $("#guess"), text = inp.value.trim();
    if (!text) return;
    inp.value = "";
    if (!this.round || this.round.over || this.amDrawer()) return UI.toast("Teraz nie zgadujesz 🙂");
    this.addGuess(App.me, text, false);
    Net.send({ type: "draw-guess", text });
  },
  addGuess(who, text, ok) {
    $("#guesses").prepend(h("li", { class: ok ? "ok" : "" }, h("b", {}, who + ": "), text));
  },

  ui() {
    const r = this.round, info = $("#drawInfo");
    const drawer = this.amDrawer() && !r.over;
    if (!r) info.textContent = "Kliknij „Rysuję!”, żeby zacząć rundę.";
    else if (r.over) info.replaceChildren("Hasło było: ", h("span", { class: "word" }, r.word));
    else if (drawer) info.replaceChildren("Rysujesz: ", h("span", { class: "word" }, r.word));
    else info.replaceChildren(`${App.partner} rysuje: `, h("span", { class: "word" }, r.mask || ""));
    $("#drawTools").classList.toggle("hidden", !drawer);
    $("#drawStart").classList.toggle("hidden", !!r && !r.over);
    $("#drawSkip").classList.toggle("hidden", !drawer);
    $("#drawGiveUp").classList.toggle("hidden", !drawer);
    $("#guess").disabled = !r || r.over || drawer;
    $("#board").style.cursor = drawer ? "crosshair" : "default";
    if (!r || r.over) $("#drawTimer").textContent = "";
    const sc = (id) => h("div", { class: "sc" }, UI.av(id), h("b", {}, this.scores[id] || 0), App.nameOf(id));
    $("#drawScore").replaceChildren(sc(App.meId), h("span", { class: "vs" }, icon("heart-fill")), sc(App.partnerId));
  },

  init() {
    this.ctx = $("#board").getContext("2d");
    this.clear();
    const cv = $("#board");
    cv.addEventListener("pointerdown", (e) => this.down(e));
    cv.addEventListener("pointermove", (e) => this.move(e));
    cv.addEventListener("pointerup", () => this.up());
    cv.addEventListener("pointercancel", () => this.up());

    $("#colors").replaceChildren(...this.COLORS.map((c) => h("button", {
      class: "color" + (c === this.color ? " on" : ""), style: `background:${c}`, title: c === "#ffffff" ? "gumka" : "",
      onclick: (e) => { this.color = c; $$(".color").forEach((b) => b.classList.toggle("on", b === e.target)); },
    })));
    $$(".size").forEach((b) => (b.onclick = () => { this.size = +b.dataset.s; $$(".size").forEach((x) => x.classList.toggle("on", x === b)); }));
    $("#drawClear").onclick = () => { if (this.amDrawer()) { this.clear(); Net.send({ type: "draw-clear" }); } };
    $("#drawStart").onclick = () => this.start();
    $("#drawSkip").onclick = () => this.skip();
    $("#drawGiveUp").onclick = () => { if (this.amDrawer()) { Net.send({ type: "draw-reveal", word: this.round.word }); this.end(null, this.round.word, "Hasło odkryte"); } };
    $("#guess").addEventListener("keydown", (e) => e.key === "Enter" && this.guess());

    App.on("draw-start", (m) => {
      this.round = { drawer: App.partnerId, mask: String(m.mask || "").slice(0, 120), start: Date.now() };
      this.clear();
      if (!m.again) { $("#guesses").replaceChildren(); UI.toast(`🎨 ${App.partner} zaczyna rysować!`); Tabs.show("draw"); }
      this.ui(); this.tick();
      $("#guess").focus();
    });
    App.on("draw-seg", (m) => {
      if (!this.round || this.round.drawer !== App.partnerId || !Array.isArray(m.pts)) return;
      const pts = m.pts.filter((p) => Array.isArray(p) && p.length === 2).slice(0, 2000);
      if (pts.length) this.line(pts, /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : "#111", Math.min(40, +m.s || 6));
    });
    App.on("draw-clear", () => { if (this.round && this.round.drawer === App.partnerId) this.clear(); });
    App.on("draw-guess", (m) => {
      if (!this.amDrawer() || this.round.over) return;
      const ok = this.norm(m.text) === this.norm(this.round.word);
      this.addGuess(App.partner, String(m.text).slice(0, 60), ok);
      if (ok) { Net.send({ type: "draw-win", word: this.round.word }); this.end(App.partnerId, this.round.word); }
    });
    App.on("draw-win", (m) => { if (this.round && !this.amDrawer()) { this.addGuess(App.me, "✅", true); this.end(App.meId, String(m.word)); } });
    App.on("draw-reveal", (m) => { if (this.round && !this.amDrawer()) this.end(null, String(m.word)); });
    this.ui();
  },
};
