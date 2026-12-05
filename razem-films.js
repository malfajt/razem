// ===== 🎡 Koło filmów =====
const Films = {
  rot: 0,
  spinning: false,
  wheelIds: null, // kolejność wycinków podczas obrotu (taka sama u obojga)
  COLORS: ["#e2456f", "#7c3aed", "#f59e0b", "#0ea5e9", "#10b981", "#ec4899", "#6366f1", "#ef4444"],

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
      h("span", { class: "t", title: f.title }, f.title),
      h("span", { class: "who" }, App.nameOf(f.owner)),
      f.url ? h("button", { class: "ghost", title: "Otwórz link", onclick: () => window.open(f.url, "_blank") }, "🔗") : null,
      h("button", { class: "ghost", title: f.watched ? "Przywróć" : "Obejrzane",
        onclick: () => Store.put("films", { ...f, watched: !f.watched }) }, f.watched ? "↩️" : "✅"),
      h("button", { class: "ghost", title: "Usuń", onclick: () => confirm(`Usunąć „${f.title}”?`) && Store.remove("films", f.id) }, "🗑️"),
    )));
  },

  draw() {
    const cv = $("#wheel"), ctx = cv.getContext("2d");
    const ids = this.spinning && this.wheelIds ? this.wheelIds : this.pending().map((f) => f.id);
    const items = ids.map((id) => (Store.data.films || {})[id]).filter(Boolean);
    const W = cv.width, R = W / 2 - 10, cx = W / 2, cy = W / 2;
    ctx.clearRect(0, 0, W, W);
    if (!items.length) {
      ctx.fillStyle = "#2a2a35"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#9a9aa8"; ctx.font = "20px system-ui"; ctx.textAlign = "center";
      ctx.fillText("Dodaj filmy do listy 🍿", cx, cy);
      return;
    }
    const seg = (Math.PI * 2) / items.length;
    items.forEach((f, i) => {
      const a0 = this.rot + i * seg;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a0 + seg); ctx.closePath();
      ctx.fillStyle = this.COLORS[i % this.COLORS.length]; ctx.fill();
      ctx.strokeStyle = "#16161c"; ctx.lineWidth = 2; ctx.stroke();
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(a0 + seg / 2);
      ctx.fillStyle = "#fff"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.font = `600 ${items.length > 14 ? 13 : 17}px system-ui`;
      let t = f.title; if (t.length > 26) t = t.slice(0, 25) + "…";
      ctx.fillText(t, R - 14, 0);
      ctx.restore();
    });
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fillStyle = "#16161c"; ctx.fill();
    ctx.font = "30px system-ui"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("🍿", cx, cy + 2);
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
      h("div", { style: "font-size:26px;font-weight:700;margin:6px 0 16px;color:var(--pink2)" }, f.title),
      h("div", { class: "row", style: "justify-content:center" },
        f.url ? h("button", { onclick: () => window.open(f.url, "_blank") }, "▶ Otwórz film") : null,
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
  },
};
