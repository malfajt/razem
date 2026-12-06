// ===== 📅 Wspólny kalendarz: jedno zdjęcie dziennie od każdego =====
const Calendar = {
  month: null, // Date ustawiona na 1. dzień oglądanego miesiąca

  iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; },
  photoOf(date, who) { return Store.get("photos", `${date}_${who}`); },

  shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, 1100 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        res(c.toDataURL("image/jpeg", 0.8));
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  },

  async upload(file) {
    const date = $("#photoDate").value || this.iso(new Date());
    try {
      const img = await this.shrink(file);
      await Store.put("photos", { id: `${date}_${App.meId}`, date, img, caption: $("#photoCaption").value.trim() });
      $("#photoCaption").value = "";
      UI.toast("📸 Zdjęcie dodane!");
      const [y, m] = date.split("-").map(Number);
      this.month = new Date(y, m - 1, 1);
      this.render();
    } catch { UI.toast("Nie udało się wczytać zdjęcia 😕"); }
  },

  render() {
    const m = this.month;
    $("#calTitle").textContent = m.toLocaleDateString("pl-PL", { month: "long", year: "numeric" });
    const grid = $("#calGrid");
    const cells = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"].map((d) => h("div", { class: "dow" }, d));
    const firstDow = (m.getDay() + 6) % 7; // poniedziałek = 0
    for (let i = 0; i < firstDow; i++) cells.push(h("div", { class: "day empty" }));
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    const today = this.iso(new Date());
    for (let d = 1; d <= days; d++) {
      const date = this.iso(new Date(m.getFullYear(), m.getMonth(), d));
      const mine = this.photoOf(date, App.meId), theirs = this.photoOf(date, App.partnerId);
      const thumb = (p) => p ? h("img", { src: p.img, alt: "" }) : h("div", { class: "none" });
      const cls = "day" + (date === today ? " today" : "") + (mine || theirs ? " has" : "") + (mine && theirs ? " both" : "");
      cells.push(h("div", { class: cls, title: mine || theirs ? "" : "Dodaj zdjęcie", onclick: () => this.open(date) },
        h("div", { class: "ph" }, thumb(mine), thumb(theirs)),
        h("span", { class: "n" }, d)));
    }
    grid.replaceChildren(...cells);

    const all = Store.list("photos");
    const both = new Set(all.filter((p) => p.owner === App.meId).map((p) => p.date));
    const together = all.filter((p) => p.owner === App.partnerId && both.has(p.date)).length;
    $("#calStats").replaceChildren(
      h("span", { class: "pill" }, `📸 ${all.length} ${plural(all.length, "zdjęcie", "zdjęcia", "zdjęć")}`),
      h("span", { class: "pill", title: "Dni, w których oboje dodaliście zdjęcie" }, `💞 ${together} ${plural(together, "wspólny dzień", "wspólne dni", "wspólnych dni")}`),
      h("span", { class: "pill", title: "Lewa połowa kratki – Twoje zdjęcie, prawa – drugiej osoby" },
        UI.av(App.meId, "xs"), "Ty", h("span", { style: "opacity:.4" }, "│"), App.partner, UI.av(App.partnerId, "xs")));
  },

  open(date) {
    const fig = (p, who) => h("figure", {},
      p ? h("img", { src: p.img, alt: "" }) : h("div", { class: "hint", style: "padding:60px 40px" }, "brak zdjęcia"),
      h("figcaption", {}, `${who}${p && p.caption ? " – " + p.caption : ""}`));
    const mine = this.photoOf(date, App.meId);
    UI.modal(
      h("h2", {}, new Date(date + "T12:00").toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long", year: "numeric" })),
      h("div", { class: "photos" }, fig(mine, App.me), fig(this.photoOf(date, App.partnerId), App.partner)),
      h("div", { class: "row", style: "justify-content:center" },
        h("button", { onclick: () => { UI.closeModal(); $("#photoDate").value = date; $("#photoFile").click(); } }, icon("camera"), mine ? "Zmień moje zdjęcie" : "Dodaj moje zdjęcie"),
        mine ? h("button", { class: "ghost", onclick: () => { if (confirm("Usunąć Twoje zdjęcie z tego dnia?")) { Store.remove("photos", mine.id); UI.closeModal(); } } }, icon("trash"), "Usuń moje") : null,
        h("button", { class: "ghost", onclick: () => UI.closeModal() }, "Zamknij")),
    );
  },

  init() {
    const now = new Date();
    this.month = new Date(now.getFullYear(), now.getMonth(), 1);
    $("#photoDate").value = this.iso(now);
    $("#photoPick").onclick = () => $("#photoFile").click();
    $("#photoFile").onchange = (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) this.upload(f); };
    $("#calPrev").onclick = () => { this.month = new Date(this.month.getFullYear(), this.month.getMonth() - 1, 1); this.render(); };
    $("#calNext").onclick = () => { this.month = new Date(this.month.getFullYear(), this.month.getMonth() + 1, 1); this.render(); };
    App.on("store", (m) => m.col === "photos" && this.render());
    App.on("put", (m) => {
      if (m.col === "photos" && !m.old && m.items?.some((p) => p.owner === App.partnerId && !p.deleted))
        UI.toast(`📸 ${App.partner} dodał(a) zdjęcie dnia!`);
    });
    this.render();
  },
};
