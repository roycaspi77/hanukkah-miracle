/* Central screen (projector / TV). Shows progress and shared findings only — never unshared solutions. */
(function () {
  const C = window.CONTENT, E = window.Engine;
  const { esc, $, hanukkiah, feedList, itemHtml, qrSvg, joinUrl, sparkle, fmtTime } = window.UI;
  const app = document.getElementById("app");
  const S = { code: "", R: null, prev: null };
  const LETTERS = [...C.candleWord.replace(/\s/g, "")];

  function askCode(msg) {
    app.innerHTML = `<div style="max-width:420px;margin:18vh auto;text-align:center"><div style="font-size:70px">🕎</div><h1>מבצע נס חנוכה</h1>
      <p class="muted">מסך מרכזי — הזינו את קוד החדר</p><input id="code" type="text" inputmode="numeric" maxlength="4">
      <p class="wrongmsg">${esc(msg || "")}</p><button class="btn big" id="go">פתיחת המסך</button></div>`;
    $("#go").onclick = () => { const c = $("#code").value.replace(/\D/g, ""); if (c.length === 4) { location.search = "?room=" + c; } };
  }

  function start(code) {
    S.code = code;
    DB.on("rooms/" + code, (v) => {
      if (!v) { askCode("החדר לא נמצא."); return; }
      const R = E.fix(v);
      S.R = R;
      const sg = UI.sig(R);
      if (sg === S.sig) return;
      S.sig = sg;
      react(R, S.prev);
      render();
      S.prev = R;
    });
    setInterval(tick, 1000);
  }

  function react(R, P) {
    if (!P) return;
    if (R.group.g4.lit > P.group.g4.lit) sparkle(innerWidth * 0.33, innerHeight * 0.4, 40);
    if (R.meta.act !== P.meta.act) sparkle(undefined, undefined, 60);
    for (const g of ["g1", "g2", "g3"]) if (R.group[g].s && !P.group[g].s) sparkle(undefined, undefined, 40);
  }

  function tick() {
    if (!S.R) return;
    const t = $("#timer");
    if (t) t.textContent = fmtTime(E.elapsed(S.R, DB.now()));
    // online dots
    document.querySelectorAll(".on-dot[data-pid]").forEach((d) => {
      const p = S.R.players[d.dataset.pid];
      d.classList.toggle("on", !!p && DB.now() - (p.lastSeen || 0) < 25000);
    });
  }

  function online(p) { return p && DB.now() - (p.lastSeen || 0) < 25000; }

  // ---------------------------------------------------------------- views
  function render() {
    const R = S.R;
    if (R.meta.status === "lobby") app.innerHTML = lobby(R);
    else if (R.meta.status === "won") app.innerHTML = victory(R);
    else app.innerHTML = game(R);
    if (R.meta.status === "paused") app.insertAdjacentHTML("beforeend", `<div class="overlay"><div><div class="moon" style="font-size:120px">🌙</div><h1>המשחק בהשהיה</h1><p class="serif" style="font-size:26px">השומר מבקש לחכות רגע...</p></div></div>`);
    tick();
  }

  function top(R) {
    const files = E.filesDone(R);
    return `<div class="screen-top">
      <div><h1>מבצע נס חנוכה</h1><div class="act-name">מערכה ${R.meta.act}: ${esc(C.story.act_names[R.meta.act])}</div></div>
      <div class="stat-pills">
        <div class="frame pill"><div class="v" id="timer">00:00</div><div class="l">זמן משימה</div></div>
        <div class="frame pill"><div class="v">${E.hintsLeft(R)}</div><div class="l">רמזים נותרו</div></div>
        <div class="frame pill"><div class="v">${files}/8</div><div class="l">תיקים פוענחו</div></div>
      </div></div>`;
  }

  function actsBar(R) {
    return `<div class="acts">${[1, 2, 3, 4, 5].map((a) => `<span class="${a < R.meta.act ? "done" : a === R.meta.act ? "cur" : ""}">${a}. ${esc(C.story.act_names[a])}</span>`).join("")}</div>`;
  }

  function players(R) {
    return `<div class="players-grid">${E.ROLE_IDS.map((rid) => {
      const r = E.roleInfo(rid), pid = E.holder(R, rid), p = R.players[pid];
      const st = R.roles[rid];
      const adopted = st.adopter && !st.owner;
      const steps = `<div class="steps">${E.PK.map((k) => `<i class="${st.p[k].s ? "done" : ""}"></i>`).join("")}</div>`;
      return `<div class="pcard ${st.done ? "done" : ""} ${!p ? "orphan" : ""}">
        <span class="ri">${r.icon}</span>
        <div style="min-width:0;flex:1"><div class="nm">${p ? `<span class="on-dot" data-pid="${pid}"></span>${esc(p.name)}` : R.meta.status === "lobby" ? "ממתין..." : "תיק יתום"}</div>
        <div class="rl">${esc(r.name)}${adopted ? " · אומץ" : ""}</div>${R.meta.status !== "lobby" ? steps : ""}</div>
        ${st.done ? `<span style="font-size:22px">🗝️</span>` : ""}</div>`;
    }).join("")}</div>`;
  }

  function board(R) {
    const list = Object.values(R.shared).sort((a, b) => a.at - b.at)
      .map((s) => E.items(R, s.rid).find((i) => i.item === s.item)).filter(Boolean);
    return `<div class="frame card"><h3>📜 לוח הממצאים המשותף</h3>${list.length ? `<div class="board">${list.map((it) => itemHtml(it, { showRole: true })).join("")}</div>` : `<p class="muted">כשחוקר ילחץ "שתף עם הקבוצה" — הממצא יופיע כאן.</p>`}</div>`;
  }

  function feed(R) {
    return `<div class="frame card"><h3>🕯️ הודעות השומר</h3><div class="feed">${feedList(R, 7).map((f) => `<div class="f ${f.kind}">${esc(f.text)}</div>`).join("")}</div></div>`;
  }

  function lobby(R) {
    const n = Object.keys(R.players).length;
    return `<div class="screen-top"><div><h1>מבצע נס חנוכה</h1><div class="act-name">מערכה 1: גיוס הצוות</div></div>
      <div class="frame pill"><div class="v">${n}/8</div><div class="l">חוקרים הצטרפו</div></div></div>
      <div class="screen-grid">
        <div class="screen-col">
          <div class="frame card lobby"><div class="qr">${qrSvg(joinUrl(S.code)) || ""}</div>
            <div><div class="muted" style="font-size:22px">סרקו את הקוד או היכנסו לכתובת והקלידו:</div>
            <div class="code-big">${S.code}</div><div class="muted" style="direction:ltr;text-align:right;font-size:16px">${esc(joinUrl(S.code))}</div></div></div>
          <div class="frame card story-lines">${C.story.intro.map((l, i) => `<p style="animation-delay:${i * 0.8}s">${esc(l)}</p>`).join("")}
            <p style="color:var(--gold2);animation-delay:3.4s">🕯️ ${esc(C.story.keeper_intro)}</p></div>
        </div>
        <div class="screen-col">
          <div class="frame card"><div class="big-hk">${hanukkiah(0, { shamash: true })}</div></div>
          ${players(R)}
        </div>
      </div>`;
  }

  function game(R) {
    const a = R.meta.act;
    let main = "";
    if (a === 2) {
      const done = E.filesDone(R);
      let solved = 0; E.ROLE_IDS.forEach((r) => (solved += E.solvedCount(R, r)));
      main = `<div class="frame card"><div class="big-hk">${hanukkiah(0, { shamash: true, numbers: true })}</div>
        <p class="center serif" style="font-size:22px">החנוכייה ממתינה... ${done}/8 תיקים פוענחו · ${solved}/24 חידות אישיות נפתרו</p></div>`;
    } else if (a === 3) {
      main = groupPanels(R);
    } else if (a === 4) {
      const lit = R.group.g4.lit;
      main = `<div class="frame card"><div class="big-hk" style="max-width:760px">${hanukkiah(lit, { letters: LETTERS, numbers: true })}</div>
        <p class="center serif" style="font-size:26px">${lit < 8 ? `דולקים ${lit} מתוך 8 · עכשיו: <b style="color:var(--flame)">נר ${lit + 1}</b>` : "כל הנרות דולקים!"}</p>
        ${R.group.g4.resets ? `<p class="center muted">משבי רוח עד עכשיו: ${R.group.g4.resets}</p>` : ""}
        <p class="center muted" style="font-size:18px">כל חוקר מחזיק אות ורמז. חברו את כל רמזי הנרות — ואל תשכחו את ההודעה המפוענחת: "${esc(C.g3.plain)}"</p></div>`;
    }
    return top(R) + actsBar(R) + `<div class="screen-grid"><div class="screen-col">${main}${board(R)}</div><div class="screen-col">${players(R)}${feed(R)}</div></div>`;
  }

  function groupPanels(R) {
    const g = R.group;
    const evs = Object.entries(C.events).sort((a, b) => a[1].pos - b[1].pos);
    const g1 = `<div class="frame card"><h3>1. ${esc(C.group.g1.title)} ${g.g1.s ? '<span class="gsolved">✓ נפתרה</span>' : ""}</h3>
      <div class="slots">${evs.map(([, e]) => `<div class="slot ${g.g1.s ? "filled" : ""}">${g.g1.s ? e.letter : "?"}</div>`).join("")}</div>
      <p class="muted">${g.g1.s ? "החשמונאים — שם המשפחה של המכבים." : "סדרו את קלפי האירועים לפי הזמן. האותיות יגלו מילה."}</p></div>`;
    const defs = C.group.g2.text.split("\n").filter((l) => /^\d\./.test(l));
    const g2 = `<div class="frame card"><h3>2. ${esc(C.group.g2.title)} ${g.g2.s ? '<span class="gsolved">✓ נפתרה</span>' : ""}</h3>
      <div class="defs">${defs.map((d) => `<div>${esc(d)}</div>`).join("")}</div>
      <p class="muted">${g.g2.s ? "הקוד נפתח!" : "לכל הגדרה — סמל אחד מבין הסמלים שמצאתם. הקוד: 4 ספרות."}</p></div>`;
    const g3 = `<div class="frame card"><h3>3. ${esc(C.group.g3.title)} ${g.g3.s ? '<span class="gsolved">✓ נפתרה</span>' : ""}</h3>
      ${g.g3.s ? `<div class="cipher big">${esc(C.g3.plain)}</div>` : `<p>${esc(C.group.g3.story)}</p>`}</div>`;
    return g1 + g2 + g3;
  }

  function victory(R) {
    const st = E.stats(R, DB.now());
    setTimeout(embers, 50);
    return `<div class="embers" id="embers"></div><div class="victory">
      <h1 style="font-size:clamp(34px,4vw,60px)">מבצע נס חנוכה</h1>
      ${hanukkiah(8, { letters: LETTERS })}
      <p class="serif" style="font-size:clamp(22px,2vw,34px);max-width:1100px">${esc(C.story.act[5])}</p>
      <div class="title">🏅 ${esc(C.team)} 🏅</div>
      <div class="vstats">
        <div class="frame pill"><div class="v">${st.solved}/${st.total}</div><div class="l">חידות נפתרו</div></div>
        <div class="frame pill"><div class="v">${st.hints}</div><div class="l">רמזים נוצלו</div></div>
        <div class="frame pill"><div class="v">${fmtTime(st.ms)}</div><div class="l">משך המשחק</div></div>
        <div class="frame pill"><div class="v">${st.completed}/${st.players}</div><div class="l">חוקרים השלימו את המשימה</div></div>
      </div>
      <div class="players-grid" style="width:min(1200px,100%)">${Object.entries(R.players).map(([pid, p]) => `<div class="pcard done"><span class="ri">${E.rolesOf(R, pid).map((r) => E.roleInfo(r).icon).join("")}</span><div class="nm">${esc(p.name)}</div></div>`).join("")}</div>
    </div>`;
  }

  function embers() {
    const box = $("#embers");
    if (!box || box.childElementCount) return;
    for (let i = 0; i < 60; i++) {
      const e = document.createElement("i");
      e.style.left = Math.random() * 100 + "%";
      e.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
      e.style.animationDuration = 5 + Math.random() * 7 + "s";
      e.style.animationDelay = -Math.random() * 10 + "s";
      box.appendChild(e);
    }
  }

  (async function boot() {
    await initDB();
    UI.demoBanner();
    const code = UI.roomParam();
    if (!code) askCode(); else start(code);
  })();
})();
