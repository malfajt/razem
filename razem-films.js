// ===== 🎡 Koło filmów =====
const Films = {
  rot: 0,
  spinning: false,
  wheelIds: null, // kolejność wycinków podczas obrotu (taka sama u obojga)
  COLORS: ["#ff5c8a", "#8b5cff", "#ff8a4d", "#1fb5a3", "#d24dff", "#4d7cff", "#ff6b6b", "#e6a01e"],
  FONT: 'Nunito, ui-rounded, "Segoe UI", system-ui, sans-serif',

  pending() { return Store.list("films").filter((f) => !f.watched).sort((a, b) => a.created - b.created); },

  add() {
    const title = $("#filmTitle").value.trim();
    if (!title) return $("#filmTitle").focus();
    let url = $("#filmUrl").value.trim();
    if (url && !/^https?:\/\//i.test(url)) url = "https://" + url;
    Store.put("films", { id: rid(), title, url, watched: false, created: Date.now() });
    $("#filmTitle").value = ""; $("#filmUrl").value = "";
    $("#filmTitle").focus();
  },

  renderList() {
    const showWatched = $("#filmShowWatched").checked;
    const items = Store.list("films").filter((f) => showWatched || !f.watched).sort((a, b) => a.created - b.created);
    const ul = $("#filmList");
    if (!items.length) {
      ul.replaceChildren(h("li", { class: "hint" }, "Dodajcie filmy, które chcecie obejrzeć – potem zakręćcie kołem!"));
      return;
    }
    ul.replaceChildren(...items.map((f) => h("li", { class: f.watched ? "done" : "" },
      UI.av(f.owner, "sm"),
      h("span", { class: "t", title: f.title }, f.title),
      h("span", { class: "acts" },
        f.url ? h("button", { class: "iconbtn", title: "Otwórz link", onclick: () => window.open(f.url, "_blank") }, icon("link")) : null,
        h("button", { class: "iconbtn", title: f.watched ? "Przywróć do listy" : "Obejrzane",
          onclick: () => Store.put("films", { ...f, watched: !f.watched }) }, icon(f.watched ? "undo" : "check")),
        h("button", { class: "iconbtn danger", title: "Usuń", onclick: () => confirm(`Usunąć „${f.title}”?`) && Store.remove("films", f.id) }, icon("trash"))),
    )));
  },

  draw() {
    const cv = $("#wheel"), ctx = cv.getContext("2d");
    const ids = this.spinning && this.wheelIds ? this.wheelIds : this.pending().map((f) => f.id);
    const items = ids.map((id) => (Store.data.films || {})[id]).filter(Boolean);
    const W = cv.width, cx = W / 2, cy = W / 2, R = W / 2 - 30;
    ctx.clearRect(0, 0, W, W);

    // obręcz z lampkami (podczas kręcenia mrugają)
    const rim = ctx.createLinearGradient(0, 0, W, W);
    rim.addColorStop(0, "#ff5c8a"); rim.addColorStop(0.55, "#e05cff"); rim.addColorStop(1, "#9b6bff");
    ctx.beginPath(); ctx.arc(cx, cy, R + 24, 0, Math.PI * 2); ctx.fillStyle = rim; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, Math.PI * 2); ctx.fillStyle = "#1a1030"; ctx.fill();
    const blink = this.spinning ? Math.floor(performance.now() / 110) : 0;
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (R + 15), cy + Math.sin(a) * (R + 15), 4.2, 0, Math.PI * 2);
      ctx.fillStyle = (i + blink) % 2 ? "#ffffff" : "rgba(255,255,255,.45)"; ctx.fill();
    }

    if (!items.length) {
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = "#241838"; ctx.fill();
      ctx.fillStyle = "#ab9fc4"; ctx.font = `700 22px ${this.FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Dodajcie filmy do listy", cx, cy - 70);
    } else {
      const seg = (Math.PI * 2) / items.length, L = this.COLORS.length;
      items.forEach((f, i) => {
        const a0 = this.rot + i * seg;
        let col = this.COLORS[i % L];
        if (i > 0 && i === items.length - 1 && i % L === 0) col = this.COLORS[2]; // żeby pierwszy i ostatni się różniły
        const g = ctx.createRadialGradient(cx, cy, R * 0.15, cx, cy, R);
        g.addColorStop(0, col); g.addColorStop(1, this.shade(col, -0.18));
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + seg); ctx.closePath();
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 2; ctx.stroke();
        ctx.save();
        ctx.translate(cx, cy); ctx.rotate(a0 + seg / 2);
        ctx.fillStyle = "#fff"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 4;
        ctx.font = `800 ${items.length > 14 ? 14 : 19}px ${this.FONT}`;
        let t = f.title; if (t.length > 24) t = t.slice(0, 23) + "…";
        ctx.fillText(t, R - 18, 0);
        ctx.restore();
      });
    }
    // środek
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 16;
    const hub = ctx.createRadialGradient(cx - 12, cy - 12, 4, cx, cy, 46);
    hub.addColorStop(0, "#ffffff"); hub.addColorStop(1, "#ffd3e2");
    ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.fillStyle = hub; ctx.fill();
    ctx.restore();
    ctx.font = `36px ${this.FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("🍿", cx, cy + 2);
  },

  // przyciemnij / rozjaśnij kolor #rrggbb
  shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.round(Math.min(255, Math.max(0, k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("");
  },

  // losuje ten, kto kliknął; drugiej osobie wysyła wynik, żeby koło kręciło się identycznie
  spinClick() {
    const list = this.pending();
    if (this.spinning || list.length < 2) return UI.toast("Dodajcie co najmniej 2 filmy 🙂");
    const ids = list.map((f) => f.id);
    const win = Math.floor(Math.random() * ids.length);
    const jit = (Math.random() - 0.5) * 0.7;
    const msg = { type: "spin", ids, win, jit };
    Net.send(msg);
    this.spin(msg, true);
  },

  spin({ ids, win, jit }, mine) {
    const winId = ids[win];
    ids = ids.filter((id) => (Store.data.films || {})[id]);
    win = ids.indexOf(winId);
    if (win < 0 || this.spinning) return;
    Tabs.show("films");
    this.spinning = true; this.wheelIds = ids;
    $("#spin").disabled = true;
    const seg = (Math.PI * 2) / ids.length;
    const start = 0;
    const end = -Math.PI / 2 - (win + 0.5 + jit) * seg + Math.PI * 2 * 7;
    const t0 = performance.now(), dur = 6000;
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 4);
      this.rot = start + (end - start) * e;
      this.draw();
      if (p < 1) return requestAnimationFrame(step);
      this.spinning = false;
      $("#spin").disabled = false;
      const f = Store.get("films", ids[win]);
      if (f) this.result(f, mine);
    };
    if (!mine) UI.toast(`🎡 ${App.partner} kręci kołem!`);
    requestAnimationFrame(step);
  },

  result(f) {
    UI.modal(
      h("div", { style: "font-size:56px" }, "🍿"),
      h("h2", {}, "Dziś oglądamy:"),
      h("div", { style: "font-size:28px;font-weight:900;margin:6px 0 18px;color:var(--pink2)" }, f.title),
      h("div", { class: "row", style: "justify-content:center" },
        f.url ? h("button", { onclick: () => window.open(f.url, "_blank") }, icon("play"), "Otwórz film") : null,
        h("button", { class: "ghost", onclick: () => { Store.put("films", { ...f, watched: true }); UI.closeModal(); } }, "✅ Oznacz jako obejrzany"),
        h("button", { class: "ghost", onclick: () => UI.closeModal() }, "Zamknij")),
      h("div", { class: "hint" }, "Pamiętajcie o włączeniu synchronizacji w okienku rozszerzenia (zakładka 🍿 Film)."),
    );
  },

  init() {
    $("#filmAdd").onclick = () => this.add();
    $("#filmTitle").addEventListener("keydown", (e) => e.key === "Enter" && this.add());
    $("#filmUrl").addEventListener("keydown", (e) => e.key === "Enter" && this.add());
    $("#filmShowWatched").onchange = () => this.renderList();
    $("#spin").onclick = () => this.spinClick();
    App.on("store", (m) => { if (m.col === "films") { this.renderList(); if (!this.spinning) this.draw(); } });
    App.on("spin", (m) => Array.isArray(m.ids) && this.spin(m, false));
    this.renderList(); this.draw();
    if (document.fonts) document.fonts.ready.then(() => !this.spinning && this.draw());
  },
};
