(() => {
  "use strict";
  const BANK = window.QUIZ_BANK, CHAPTERS = window.QUIZ_CHAPTERS;
  if (!BANK) return;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
  };
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const LETTERS = ["A", "B", "C", "D", "E"];
  const TOPICS = Object.keys(BANK);
  const TAUGHT = TOPICS.filter((t) => BANK[t].taught);

  // Turn a raw bank row into a playable question with shuffled options
  const prep = (topic, idx) => {
    const [q, opts, a, e, k] = BANK[topic].items[idx];
    const order = shuffle(opts.map((_, i) => i));
    return { topic, idx, q, opts: order.map((i) => opts[i]), a: order.indexOf(a), e: e || "", k: k || opts[a] };
  };
  const reprep = (item) => prep(item.topic, item.idx);
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  /* =================== KUIS PER BAB =================== */
  const buildChapterQuiz = (host, topic) => {
    const B = BANK[topic];
    const N = Math.min(10, B.items.length);
    const box = document.createElement("div");
    box.className = "w98 cq";
    box.id = "cq-" + topic;
    box.innerHTML = `
      <div class="w98-bar"><h3>Kuis_${esc(B.short.replace(/\s+/g, "_"))}.exe — ${N} soal</h3><span class="w98-btns" aria-hidden="true"><i>_</i><i>□</i><i>×</i></span></div>
      <div class="w98-body">
        <div class="cq-head">
          <span class="cq-badge ${B.taught ? "yes" : "no"}">${B.taught ? "✓ SUDAH DIAJARKAN" : "BELUM DIAJARKAN"}</span>
          <span>${esc(B.name)} · ${N} soal acak dari bank ${B.items.length} soal${B.taught ? " · ikut masuk Simulasi Kuis" : ""}</span>
        </div>
        <form class="quiz" onsubmit="return false"></form>
        <div class="btn-row" style="align-items:center">
          <button class="bevel-btn" type="button" data-act="check">Periksa jawaban</button>
          <button class="bevel-btn" type="button" data-act="new">Soal baru (acak)</button>
          <span class="score-box" aria-live="polite"></span>
        </div>
      </div>`;
    host.appendChild(box);
    const form = $("form", box), score = $(".score-box", box);
    let set = [];
    const render = () => {
      set = shuffle(B.items.map((_, i) => i)).slice(0, N).map((i) => prep(topic, i));
      form.classList.remove("checked");
      form.innerHTML = set.map((it, n) => `
        <div class="q-card"><fieldset>
          <legend><span class="qn">${String(n + 1).padStart(2, "0")}</span>${esc(it.q)}</legend>
          <div class="q-opts">${it.opts.map((o, j) => `<label><input type="radio" name="${topic}-${n}" value="${j}"><span><b>${LETTERS[j]}.</b> ${esc(o)}</span></label>`).join("")}</div>
          <p class="q-explain">${esc(it.e)}<br><span class="key-isian">Kunci isian: ${esc(it.k)}</span></p>
        </fieldset></div>`).join("");
      score.textContent = "";
    };
    const check = () => {
      let s = 0, empty = 0;
      set.forEach((it, n) => {
        const picked = $(`input[name="${topic}-${n}"]:checked`, form);
        if (!picked) empty++;
        $$(`input[name="${topic}-${n}"]`, form).forEach((inp) => {
          const lab = inp.closest("label");
          lab.classList.remove("right", "wrong");
          if (Number(inp.value) === it.a) lab.classList.add("right");
          else if (inp.checked) lab.classList.add("wrong");
        });
        if (picked && Number(picked.value) === it.a) s++;
      });
      form.classList.add("checked");
      score.textContent = `Skor: ${s} / ${set.length}${empty ? ` (${empty} kosong)` : ""}`;
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]");
      if (!b) return;
      if (b.dataset.act === "check") check();
      else { render(); box.scrollIntoView({ block: "start", behavior: "smooth" }); }
    });
    render();
  };

  Object.keys(CHAPTERS || {}).forEach((id) => {
    const sec = document.getElementById(id);
    if (!sec) return;
    const body = $(".chapter-body", sec);
    if (!body) return;
    const host = document.createElement("div");
    host.className = "stack cq-host";
    host.style.marginTop = "20px";
    const stack = $(":scope > .stack", body);
    (stack || body).appendChild(host);
    CHAPTERS[id].forEach((t) => BANK[t] && buildChapterQuiz(host, t));
  });

  /* =================== SIMULASI =================== */
  const setup = $("#simSetup");
  if (!setup) return;
  const run = $("#simRun"), result = $("#simResult");
  const COUNTS = [25, 50, 75, 100, 0]; // 0 = semua
  let count = 50, timerSec = 0;
  let S = null; // running session

  // topic checkboxes
  const topicBox = $("#simTopics");
  topicBox.innerHTML = TOPICS.map((t) => `<label class="${BANK[t].taught ? "" : "off"}"><input type="checkbox" value="${t}" ${BANK[t].taught ? "checked" : ""}><span>${esc(BANK[t].short)}${BANK[t].taught ? "" : " <em style='font-size:12px'>(belum diajarkan)</em>"}</span><small>${BANK[t].items.length} SOAL</small></label>`).join("");
  const selected = () => $$("input:checked", topicBox).map((i) => i.value);
  const poolSize = () => selected().reduce((s, t) => s + BANK[t].items.length, 0);

  const countBox = $("#simCount");
  const renderCounts = () => {
    const P = poolSize();
    countBox.innerHTML = COUNTS.map((c) => `<button type="button" class="bevel-btn" data-v="${c}" aria-pressed="${c === count}" ${c && c > P ? "disabled" : ""}>${c ? c + " soal" : "Semua (" + P + ")"}</button>`).join("");
    if (count && count > P) { count = 0; renderCounts(); return; }
    $("#simPoolInfo").textContent = `Bank terpilih: ${P} soal dari ${selected().length} materi. Soal diambil merata dari tiap materi, urutan dan pilihan jawaban diacak.`;
    $("#simStart").disabled = P === 0;
  };
  countBox.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || b.disabled) return; count = Number(b.dataset.v); renderCounts(); });
  topicBox.addEventListener("change", renderCounts);
  $("#simAllTaught").addEventListener("click", () => { $$("input", topicBox).forEach((i) => (i.checked = TAUGHT.includes(i.value))); renderCounts(); });
  $("#simNone").addEventListener("click", () => { $$("input", topicBox).forEach((i) => (i.checked = false)); renderCounts(); });
  const timerBtns = $$("#simTimer button");
  timerBtns.forEach((b) => b.addEventListener("click", () => { timerSec = Number(b.dataset.v); timerBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); }));

  const history = () => { try { return JSON.parse(store.get("inv-sim-history") || "[]") || []; } catch (e) { return []; } };
  const renderBest = () => {
    const h = history();
    if (!h.length) { $("#simBest").textContent = ""; return; }
    const best = h.reduce((m, x) => (x.pct > m.pct ? x : m), h[0]);
    const last = h[h.length - 1];
    $("#simBest").textContent = `Terakhir: ${last.pct}% (${last.right}/${last.n}) · Terbaik: ${best.pct}% (${best.right}/${best.n})`;
  };

  // Balanced pick: round-robin across selected topics
  const pick = (topics, n) => {
    const lists = topics.map((t) => shuffle(BANK[t].items.map((_, i) => i)).map((i) => [t, i]));
    const out = [];
    const total = lists.reduce((s, l) => s + l.length, 0);
    const want = n ? Math.min(n, total) : total;
    while (out.length < want) {
      for (const l of lists) { if (l.length && out.length < want) out.push(l.shift()); }
    }
    return shuffle(out).map(([t, i]) => prep(t, i));
  };

  const startSession = (items, label) => {
    clearInterval(S && S.tick);
    S = {
      items, ans: new Array(items.length).fill(null), flag: new Array(items.length).fill(false),
      typed: new Array(items.length).fill(""), shown: new Array(items.length).fill(false),
      cur: 0, isian: $("#simIsian").checked, instant: $("#simInstant").checked,
      left: timerSec ? timerSec * items.length : 0, started: Date.now(), tick: null, label: label || "Simulasi",
    };
    setup.hidden = true; result.hidden = true; run.hidden = false;
    $("#simRunTitle").textContent = `${S.label} — ${items.length} soal${S.isian ? " · mode isian" : ""}${timerSec ? ` · ${timerSec} dtk/soal` : ""}`;
    const clock = $("#simClock");
    clock.hidden = !timerSec;
    if (timerSec) {
      clock.textContent = mmss(S.left);
      S.tick = setInterval(() => {
        S.left--;
        clock.textContent = mmss(Math.max(0, S.left));
        clock.classList.toggle("low", S.left <= 60);
        if (S.left <= 0) { clearInterval(S.tick); finish(true); }
      }, 1000);
    }
    renderQ();
    run.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const renderQ = () => {
    const i = S.cur, it = S.items[i], n = S.items.length;
    $("#simPos").textContent = `SOAL ${i + 1} / ${n}`;
    const tag = $("#simTopicTag");
    tag.textContent = BANK[it.topic].short;
    tag.style.background = BANK[it.topic].taught ? "var(--lime)" : "#eee";
    const answered = S.ans.filter((a) => a !== null).length;
    $("#simProg").style.width = (answered / n) * 100 + "%";
    const locked = S.instant && S.ans[i] !== null;
    const hide = S.isian && !S.shown[i] && S.ans[i] === null;
    let html = `<p class="sim-q"><span class="qn">SOAL ${i + 1} · ${esc(BANK[it.topic].short.toUpperCase())}</span>${esc(it.q)}</p>`;
    if (S.isian) {
      html += `<div class="sim-isian"><label for="simType" class="mode-note" style="margin:0">Ketik jawaban isian singkatmu (tidak dinilai, dibandingkan dengan kunci di pembahasan):</label>
        <input id="simType" class="inp" type="text" autocomplete="off" value="${esc(S.typed[i])}" placeholder="Jawaban singkat…">
        ${hide ? '<button type="button" class="bevel-btn" id="simReveal" style="justify-self:start">Tampilkan pilihan (Enter)</button>' : ""}</div>`;
    }
    if (!hide) {
      html += `<div class="sim-opts" role="group" aria-label="Pilihan jawaban">${it.opts.map((o, j) => {
        let cls = "";
        if (locked) cls = j === it.a ? "right" : S.ans[i] === j ? "wrong" : "";
        return `<button type="button" class="sim-opt ${cls}" data-j="${j}" aria-pressed="${S.ans[i] === j}" ${locked ? "disabled" : ""}><span class="key">${LETTERS[j]}</span><span>${esc(o)}</span></button>`;
      }).join("")}</div>`;
      if (locked) html += `<p class="sim-feedback">${S.ans[i] === it.a ? '<b class="ok">Benar.</b>' : `<b class="err">Salah.</b> Jawaban: <b>${LETTERS[it.a]}. ${esc(it.opts[it.a])}</b>.`} ${esc(it.e)}</p>`;
    }
    $("#simCard").innerHTML = html;
    $("#simPrev").disabled = i === 0;
    $("#simNext").textContent = i === n - 1 ? "Ke soal pertama ▶" : "Berikutnya ▶";
    $("#simFlag").setAttribute("aria-pressed", String(S.flag[i]));
    renderMap();
    const typeInp = $("#simType");
    if (typeInp && hide) typeInp.focus({ preventScroll: true });
  };

  const renderMap = () => {
    const n = S.items.length;
    $("#simMap").innerHTML = S.items.map((it, k) => {
      const c = [S.ans[k] !== null ? "ans" : "", S.flag[k] ? "flag" : "", k === S.cur ? "cur" : ""].join(" ");
      return `<button type="button" class="${c}" data-k="${k}" aria-label="Soal ${k + 1}${S.ans[k] !== null ? ", dijawab" : ""}${S.flag[k] ? ", ragu" : ""}">${k + 1}</button>`;
    }).join("");
    const answered = S.ans.filter((a) => a !== null).length, flagged = S.flag.filter(Boolean).length;
    $("#simMapInfo").textContent = `· ${answered}/${n} dijawab${flagged ? ` · ${flagged} ragu` : ""}`;
  };

  const go = (k) => { if (!S) return; S.cur = (k + S.items.length) % S.items.length; renderQ(); };
  const choose = (j) => {
    if (!S) return;
    const i = S.cur;
    if (S.instant && S.ans[i] !== null) return;
    if (S.isian && !S.shown[i] && S.ans[i] === null) return;
    S.ans[i] = j;
    renderQ();
  };
  const reveal = () => { if (!S) return; const t = $("#simType"); if (t) S.typed[S.cur] = t.value; S.shown[S.cur] = true; renderQ(); };

  $("#simCard").addEventListener("click", (e) => {
    const b = e.target.closest(".sim-opt");
    if (b) { choose(Number(b.dataset.j)); return; }
    if (e.target.closest("#simReveal")) reveal();
  });
  $("#simCard").addEventListener("input", (e) => { if (e.target.id === "simType" && S) S.typed[S.cur] = e.target.value; });
  $("#simCard").addEventListener("keydown", (e) => {
    if (e.target.id === "simType" && e.key === "Enter") { e.preventDefault(); if (!S.shown[S.cur]) reveal(); }
  });
  $("#simPrev").addEventListener("click", () => go(S.cur - 1));
  $("#simNext").addEventListener("click", () => go(S.cur + 1));
  $("#simFlag").addEventListener("click", () => { S.flag[S.cur] = !S.flag[S.cur]; renderQ(); });
  $("#simMap").addEventListener("click", (e) => { const b = e.target.closest("button[data-k]"); if (b) go(Number(b.dataset.k)); });
  $("#simFinish").addEventListener("click", () => {
    const empty = S.ans.filter((a) => a === null).length;
    if (empty && !window.confirm(`Masih ada ${empty} soal kosong. Selesaikan dan nilai sekarang?`)) return;
    finish(false);
  });

  document.addEventListener("keydown", (e) => {
    if (!S || run.hidden) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const r = run.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const k = e.key.toLowerCase();
    const map = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 };
    if (k in map) { e.preventDefault(); if (map[k] < S.items[S.cur].opts.length) choose(map[k]); }
    else if (e.key === "ArrowRight") { e.preventDefault(); go(S.cur + 1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); go(S.cur - 1); }
    else if (k === "r") { e.preventDefault(); S.flag[S.cur] = !S.flag[S.cur]; renderQ(); }
  });

  let last = null; // last finished session
  let filter = "wrong";
  const finish = (timeUp) => {
    clearInterval(S.tick);
    const n = S.items.length;
    let right = 0, empty = 0;
    const per = {};
    S.items.forEach((it, i) => {
      per[it.topic] = per[it.topic] || { r: 0, n: 0 };
      per[it.topic].n++;
      if (S.ans[i] === null) empty++;
      else if (S.ans[i] === it.a) { right++; per[it.topic].r++; }
    });
    const pct = Math.round((right / n) * 100);
    const secs = Math.round((Date.now() - S.started) / 1000);
    last = S; S = null;
    run.hidden = true; result.hidden = false;
    const msg = pct >= 85 ? "Mantap, siap kuis!" : pct >= 70 ? "Sudah bagus, ulangi soal yang salah." : pct >= 50 ? "Lumayan, baca lagi bagian yang masih merah." : "Pelajari ulang materinya lalu coba lagi.";
    $("#simScore").innerHTML = `<span class="big-code">${pct}%</span><div><p style="font-size:18px"><b>${right}</b> benar dari <b>${n}</b> soal · ${n - right - empty} salah · ${empty} kosong</p>
      <p class="mode-note" style="margin-top:4px">Waktu: ${mmss(secs)}${timeUp ? " · <b class='err'>waktu habis</b>" : ""}${last.isian ? " · mode isian singkat" : ""}</p><p style="margin-top:6px"><b>${msg}</b></p></div>`;
    $("#simBreak").innerHTML = Object.keys(per).sort((a, b) => per[a].r / per[a].n - per[b].r / per[b].n).map((t) => {
      const p = Math.round((per[t].r / per[t].n) * 100);
      return `<div class="bar-row" style="grid-template-columns:110px 1fr 70px"><b style="font-family:var(--f-display);font-size:13px;font-weight:600">${esc(BANK[t].short)}</b><div class="bar-track"><div class="bar-fill ${p < 60 ? "neg" : ""}" style="left:0;width:${p}%"></div></div><span class="val">${per[t].r}/${per[t].n}</span></div>`;
    }).join("");
    $("#simRetryWrong").disabled = right === n;
    const h = history(); h.push({ pct, right, n, t: Date.now() }); store.set("inv-sim-history", JSON.stringify(h.slice(-20)));
    filter = right === n ? "all" : "wrong";
    renderReview();
    result.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  const renderReview = () => {
    $$("#simFilter button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === filter)));
    const L = last;
    const rows = L.items.map((it, i) => ({ it, i })).filter(({ it, i }) =>
      filter === "all" ? true : filter === "flag" ? L.flag[i] : L.ans[i] !== it.a);
    $("#simReview").innerHTML = rows.length ? rows.map(({ it, i }) => {
      const a = L.ans[i], ok = a === it.a;
      return `<div class="rv ${ok ? "good" : "bad"}">
        <p class="rv-q"><small>NO. ${i + 1} · ${esc(BANK[it.topic].short.toUpperCase())}${L.flag[i] ? " · RAGU" : ""}</small>${esc(it.q)}</p>
        <p>Jawabanmu: ${a === null ? "<i>kosong</i>" : `<b class="${ok ? "ok" : "err"}">${LETTERS[a]}. ${esc(it.opts[a])}</b>`}</p>
        ${ok ? "" : `<p>Jawaban benar: <b class="ok">${LETTERS[it.a]}. ${esc(it.opts[it.a])}</b></p>`}
        ${L.isian && L.typed[i] ? `<p>Isianmu: <i>${esc(L.typed[i])}</i></p>` : ""}
        <p><span class="key-isian">Kunci isian: ${esc(it.k)}</span></p>
        <p class="mode-note" style="margin-top:4px">${esc(it.e)}</p></div>`;
    }).join("") : `<p class="mode-note">Tidak ada soal di kategori ini.</p>`;
  };
  $("#simFilter").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || !last) return; filter = b.dataset.v; renderReview(); });

  $("#simStart").addEventListener("click", () => {
    const t = selected();
    if (!t.length) return;
    startSession(pick(t, count), "Simulasi");
  });
  $("#simRetryWrong").addEventListener("click", () => {
    if (!last) return;
    const wrong = last.items.filter((it, i) => last.ans[i] !== it.a).map(reprep);
    if (wrong.length) startSession(shuffle(wrong), "Ulangi soal salah");
  });
  $("#simAgain").addEventListener("click", () => { const t = selected(); if (t.length) startSession(pick(t, count), "Simulasi"); });
  $("#simSetupBtn").addEventListener("click", () => { result.hidden = true; run.hidden = true; setup.hidden = false; renderBest(); setup.scrollIntoView({ block: "start", behavior: "smooth" }); });

  const total = TAUGHT.reduce((s, t) => s + BANK[t].items.length, 0);
  const lede = $("#simLede");
  if (lede) lede.textContent = `Bank ${total} soal pilihan ganda dari materi yang sudah dijelaskan Bu Ratna: ${TAUGHT.map((t) => BANK[t].short).join(", ")}.`;
  renderCounts();
  renderBest();
})();
