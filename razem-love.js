// ===== 💌 Myślę o Tobie + ❓ Pytanie dnia (te same kanały co w okienku rozszerzenia) =====
const loveTopic = (who) => `wt-love-${App.pair}-${slug(who)}`;
const qaTopic = () => `wt-qa-${App.pair}`;

async function pushNtfy(topic, title, message, extra = {}) {
  const r = await fetch(NTFY, { method: "POST", body: JSON.stringify({ topic, title, message, ...extra }) });
  if (!r.ok) throw new Error("ntfy " + r.status);
}

const Love = {
  // duże serce wysyła „Myślę o Tobie”, a te poniżej są pod nim
  LIST: [
    ["🥺", "Tęsknię za Tobą"], ["🤗", "Przytulam Cię mocno"], ["💋", "Buziak!"], ["😊", "Uśmiechnij się"],
    ["☀️", "Dzień dobry, kochanie"], ["🌙", "Dobranoc, kocham Cię"], ["📞", "Zadzwoń, jak możesz"], ["🍿", "Oglądamy coś dziś?"],
  ],
  async send(emoji, text, from) {
    const st = $("#loveStatus");
    if (from) UI.burst(from, emoji === "❤️" || emoji === "💌" ? undefined : [emoji, "💖", "💕"]);
    st.className = "status"; st.textContent = "Wysyłanie…";
    try {
      await pushNtfy(loveTopic(App.partner), `${emoji} ${App.me}`, text, { priority: 5 });
      st.classList.add("ok"); st.textContent = `${emoji} Wysłano do ${App.partner} ✓`;
    } catch {
      st.classList.add("err"); st.textContent = "Nie udało się wysłać 😕 spróbuj za chwilę";
    }
  },
  copy(text, btn) {
    navigator.clipboard.writeText(text).then(() => {
      const old = btn.textContent; btn.textContent = "Skopiowano ✓";
      setTimeout(() => (btn.textContent = old), 1500);
    });
  },
  init() {
    $("#loveButtons").replaceChildren(...this.LIST.map(([e, t]) =>
      h("button", { class: "chip", onclick: (ev) => this.send(e, t, ev.currentTarget) }, h("b", {}, e), h("span", {}, t))));
    $("#bigLove").onclick = (ev) => this.send("❤️", "Myślę o Tobie", ev.currentTarget);
    const custom = () => {
      const t = $("#loveCustom").value.trim();
      if (!t) return $("#loveCustom").focus();
      this.send("💌", t, $("#loveSend")); $("#loveCustom").value = "";
    };
    $("#loveSend").onclick = custom;
    $("#loveCustom").addEventListener("keydown", (e) => e.key === "Enter" && custom());
    $("#myTopic").textContent = loveTopic(App.me);
    $("#partnerTopic").textContent = loveTopic(App.partner);
    $("#partnerTopicName").textContent = App.partner;
    $("#copyMyTopic").onclick = (e) => this.copy(loveTopic(App.me), e.target);
    $("#copyPartnerTopic").onclick = (e) => this.copy(loveTopic(App.partner), e.target);
  },
};

const QA = {
  REPUBLISH_MS: 6 * 3600 * 1000,
  qa: {}, published: {},
  today() { return Calendar.iso(new Date()); },
  questionFor(date) {
    const [y, m, d] = date.split("-").map(Number);
    return QUESTIONS[Math.floor(Date.UTC(y, m - 1, d) / 86400000) % QUESTIONS.length];
  },
  async save() { await Platform.kv.set({ qa: this.qa, qaPublished: this.published }); },

  render() {
    const date = this.today(), qa = this.qa[date] || {};
    $("#qaDate").textContent = new Date().toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
    $("#qaQuestion").textContent = this.questionFor(date);
    $("#qaMineBox").classList.toggle("hidden", !!qa.mine);
    $("#qaMine").classList.toggle("hidden", !qa.mine);
    $("#qaMineText").textContent = qa.mine || "";
    const box = $("#qaTheirsBox");
    box.className = "bubble theirs";
    if (qa.theirs && qa.mine) {
      $("#qaTheirsWho").textContent = App.partner;
      $("#qaTheirs").textContent = qa.theirs;
    } else if (qa.theirs) {
      box.classList.add("locked");
      $("#qaTheirsWho").textContent = `🔒 ${App.partner} już odpowiedział(a)`;
      $("#qaTheirs").textContent = "Odpowiedz, żeby zobaczyć 👀";
    } else if (qa.mine) {
      box.classList.add("waiting");
      $("#qaTheirsWho").textContent = App.partner;
      $("#qaTheirs").replaceChildren(h("span", { class: "typing" }, h("i"), h("i"), h("i")));
    } else box.classList.add("hidden");
    const past = Object.entries(this.qa).filter(([d, v]) => d !== date && v.mine && v.theirs).sort((a, b) => b[0].localeCompare(a[0]));
    const day = (d) => new Date(d + "T12:00").toLocaleDateString("pl-PL", { day: "numeric", month: "long", year: "numeric" });
    $("#qaArchive").replaceChildren(...(past.length ? past.map(([d, v]) => h("div", { class: "card" },
      h("div", { class: "eyebrow" }, day(d)), h("div", { class: "q" }, v.q || this.questionFor(d)),
      h("div", { class: "bubble mine" }, h("div", { class: "who" }, "Ty"), h("div", { class: "answer" }, v.mine)),
      h("div", { class: "bubble theirs" }, h("div", { class: "who" }, App.partner), h("div", { class: "answer" }, v.theirs))))
      : [h("div", { class: "hint" }, "Tu pojawią się pytania, na które oboje odpowiedzieliście.")]));
  },

  async publish(date, answer) {
    await pushNtfy(qaTopic(), "qa", JSON.stringify({ from: App.meId, date, answer }));
    this.published[date] = Date.now();
    await this.save();
  },

  async refresh() {
    try {
      const r = await fetch(`${NTFY}${qaTopic()}/json?poll=1&since=all`);
      for (const line of (await r.text()).split("\n")) {
        if (!line.trim()) continue;
        let m; try { m = JSON.parse(JSON.parse(line).message); } catch { continue; }
        if (!m || !m.date || typeof m.answer !== "string") continue;
        const cur = this.qa[m.date] || { q: this.questionFor(m.date) };
        if (m.from === App.partnerId) cur.theirs = m.answer;
        else if (m.from === App.meId && !cur.mine) cur.mine = m.answer; // odpowiedź z mojego drugiego urządzenia
        else continue;
        this.qa[m.date] = cur;
      }
      await this.save();
    } catch {}
    this.render();
    const date = this.today(), mine = this.qa[date];
    if (mine && mine.mine && !mine.theirs && Date.now() - (this.published[date] || 0) > this.REPUBLISH_MS)
      this.publish(date, mine.mine).catch(() => {});
  },

  async send() {
    const answer = $("#qaInput").value.trim();
    if (!answer) return $("#qaInput").focus();
    const date = this.today();
    $("#qaSend").disabled = true;
    try {
      await this.publish(date, answer);
      this.qa[date] = { q: this.questionFor(date), ...(this.qa[date] || {}), mine: answer };
      await this.save();
      pushNtfy(loveTopic(App.partner), `❓ ${App.me} odpowiedział(a) na pytanie dnia`, "Odpowiedz, żeby zobaczyć odpowiedź 👀").catch(() => {});
      this.render();
    } catch { UI.toast("Nie udało się wysłać odpowiedzi 😕"); }
    $("#qaSend").disabled = false;
  },

  async init() {
    const s = await Platform.kv.get(["qa", "qaPublished"]);
    this.qa = s.qa || {}; this.published = s.qaPublished || {};
    $("#qaSend").onclick = () => this.send();
    App.on("tab", (m) => m.name === "qa" && this.refresh());
    this.render();
  },
};
