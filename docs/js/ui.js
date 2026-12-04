/* Shared UI helpers for all three screens. */
(function () {
  const C = window.CONTENT;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // content text is trusted (written by us): keep its <b> tags, turn newlines into <br>
  const rich = (s) => String(s || "").replace(/\n/g, "<br>");
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  function fmtTime(ms) {
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const two = (n) => String(n).padStart(2, "0");
    return (h ? h + ":" + two(m) : two(m)) + ":" + two(x);
  }

  // ---------------------------------------------------------------- toasts & modals
  function toast(text, kind) {
    let box = $("#toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.appendChild(box); }
    const t = document.createElement("div");
    t.className = "toast " + (kind || "");
    t.innerHTML = text;
    box.appendChild(t);
    setTimeout(() => t.classList.add("out"), 3800);
    setTimeout(() => t.remove(), 4400);
  }

  function modal(html, buttons) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "modal-wrap";
      wrap.innerHTML = `<div class="modal frame">${html}<div class="modal-btns">${buttons
        .map((b, i) => `<button class="btn ${b.cls || ""}" data-i="${i}">${b.label}</button>`).join("")}</div></div>`;
      document.body.appendChild(wrap);
      wrap.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-i]");
        if (!b) return;
        wrap.remove();
        resolve(buttons[+b.dataset.i].value);
      });
    });
  }
  const confirmBox = (html, yes, no) => modal(html, [{ label: yes || "כן", value: true, cls: "gold" }, { label: no || "ביטול", value: false, cls: "ghost" }]);

  // ---------------------------------------------------------------- effects
  function sparkle(x, y, n) {
    const layer = document.createElement("div");
    layer.className = "sparkles";
    const cx = x == null ? innerWidth / 2 : x, cy = y == null ? innerHeight / 2 : y;
    for (let i = 0; i < (n || 26); i++) {
      const s = document.createElement("i");
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 160;
      s.style.left = cx + "px"; s.style.top = cy + "px";
      s.style.setProperty("--dx", Math.cos(a) * d + "px");
      s.style.setProperty("--dy", Math.sin(a) * d + "px");
      s.style.animationDelay = Math.random() * 0.15 + "s";
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 1600);
  }
  function shake(el) { if (!el) return; el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }

  // ---------------------------------------------------------------- hanukkiah
  // lit: number of candles lit (1..8, lit from the right like a real hanukkiah), shamash always lit when lit>0 or opts.shamash
  function hanukkiah(lit, opts) {
    opts = opts || {};
    const W = 560, base = 250;
    const xs = [];
    for (let i = 0; i < 8; i++) xs.push(i < 4 ? W / 2 - 48 - (3 - i) * 56 : W / 2 + 48 + (i - 4) * 56);
    // candle #1 is the right-most
    const order = xs.slice().reverse();
    let svg = `<svg class="hanukkiah ${opts.cls || ""}" viewBox="0 0 ${W} 300" role="img" aria-label="חנוכייה, ${lit} נרות דולקים">
      <defs>
        <radialGradient id="fg" cx="50%" cy="62%" r="60%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".35" stop-color="#ffd25a"/><stop offset=".75" stop-color="#ff7a1a"/><stop offset="1" stop-color="#ff5a00" stop-opacity="0"/></radialGradient>
        <radialGradient id="halo" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffb347" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
        <linearGradient id="gold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f6dc8a"/><stop offset="1" stop-color="#a97b22"/></linearGradient>
      </defs>
      <path d="M40 ${base} Q ${W / 2} ${base + 70} ${W - 40} ${base}" fill="none" stroke="url(#gold)" stroke-width="8"/>
      <rect x="${W / 2 - 8}" y="120" width="16" height="${base - 120 + 34}" fill="url(#gold)"/>
      <path d="M${W / 2 - 70} 296 Q ${W / 2} 262 ${W / 2 + 70} 296 Z" fill="url(#gold)"/>`;
    order.forEach((x, i) => {
      const n = i + 1, on = n <= lit;
      svg += `<g class="cand ${on ? "on" : ""}" data-n="${n}">
        <path d="M${x} ${base + 4} Q ${x + (W / 2 - x) * 0.25} ${base + 40} ${W / 2} ${base + 36}" fill="none" stroke="url(#gold)" stroke-width="5"/>
        <rect x="${x - 13}" y="${base - 8}" width="26" height="12" rx="3" fill="url(#gold)"/>
        <rect x="${x - 7}" y="${base - 66}" width="14" height="58" rx="3" class="wax"/>
        ${on ? `<circle cx="${x}" cy="${base - 86}" r="40" fill="url(#halo)" class="halo"/><path class="flame" d="M${x} ${base - 106} C ${x + 11} ${base - 88}, ${x + 9} ${base - 70}, ${x} ${base - 68} C ${x - 9} ${base - 70}, ${x - 11} ${base - 88}, ${x} ${base - 106} Z" fill="url(#fg)"/>` : `<line x1="${x}" y1="${base - 66}" x2="${x}" y2="${base - 72}" stroke="#333" stroke-width="2"/>`}
        ${opts.numbers ? `<text x="${x}" y="${base + 26}" text-anchor="middle" class="cnum">${n}</text>` : ""}
        ${opts.letters && on ? `<text x="${x}" y="${base - 30}" text-anchor="middle" class="cletter">${esc(opts.letters[i] || "")}</text>` : ""}
      </g>`;
    });
    const sx = W / 2, sy = 110, shOn = lit > 0 || opts.shamash;
    svg += `<g class="cand shamash ${shOn ? "on" : ""}">
      <rect x="${sx - 15}" y="${sy}" width="30" height="12" rx="3" fill="url(#gold)"/>
      <rect x="${sx - 8}" y="${sy - 60}" width="16" height="60" rx="3" class="wax"/>
      ${shOn ? `<circle cx="${sx}" cy="${sy - 80}" r="44" fill="url(#halo)" class="halo"/><path class="flame" d="M${sx} ${sy - 102} C ${sx + 12} ${sy - 84}, ${sx + 10} ${sy - 64}, ${sx} ${sy - 62} C ${sx - 10} ${sy - 64}, ${sx - 12} ${sy - 84}, ${sx} ${sy - 102} Z" fill="url(#fg)"/>` : ""}
    </g></svg>`;
    return svg;
  }

  // ---------------------------------------------------------------- QR
  function qrSvg(text) {
    if (typeof qrcode !== "function") return "";
    const q = qrcode(0, "M"); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }

  // ---------------------------------------------------------------- bits
  function baseUrl() { return location.href.replace(/[?#].*$/, "").replace(/[^/]*$/, ""); }
  const joinUrl = (code) => baseUrl() + "index.html?room=" + code;
  const screenUrl = (code) => baseUrl() + "screen.html?room=" + code;
  const roomParam = () => (new URLSearchParams(location.search).get("room") || "").replace(/\D/g, "").slice(0, 4);

  function demoBanner() {
    if (window.DB && DB.mode === "local") {
      const b = document.createElement("div");
      b.className = "demo-banner";
      b.textContent = "מצב הדגמה מקומי — כל המסכים חייבים לרוץ בלשוניות של אותו דפדפן";
      document.body.appendChild(b);
    }
  }

  // run an engine action atomically on the room
  async function act(code, fn) {
    let result = { ok: false, err: "noroom" };
    await DB.tx("rooms/" + code, (cur) => {
      if (!cur) { result = { ok: false, err: "noroom" }; return cur; }
      const R = Engine.fix(cur);
      const out = fn(R, DB.now());
      if (out && out.meta) { result = { ok: true }; return out; }
      result = out || { ok: true };
      return R;
    });
    return result;
  }

  // signature of a room ignoring heartbeat fields, to skip pointless re-renders
  const sig = (R) => JSON.stringify(R, (k, v) => (k === "lastSeen" ? undefined : v));

  function feedList(R, n) {
    return Object.keys(R.feed || {}).sort().reverse().slice(0, n || 10).map((k) => R.feed[k]);
  }

  function itemHtml(it, opts) {
    opts = opts || {};
    const role = Engine.roleInfo(it.rid);
    let body = "";
    if (it.item === "art") body = `<div class="art"><span class="sym">${it.sym}</span><div><b>${esc(it.name)}</b><div class="digit">הספרה: <b>${it.digit}</b></div></div></div>`;
    else if (it.item === "event") body = `<div class="event-card"><span class="ev-letter">${esc(it.letter)}</span><div>${esc(it.text)}</div></div>`;
    else if (it.grid) body = `<p>${esc(it.text)}</p><table class="lgrid small" dir="rtl">${it.grid.map((r) => "<tr>" + r.map((c) => `<td>${c}</td>`).join("") + "</tr>").join("")}</table>`;
    else if (it.cipher) body = `<div class="cipher big">${esc(it.text)}</div>`;
    else body = `<p>${rich(esc(it.text))}</p>`;
    return `<div class="item ${it.item}" data-item="${it.item}" data-rid="${it.rid}">
      <div class="item-head"><span class="item-title">${esc(it.title)}</span>${opts.showRole ? `<span class="item-role">${role.icon} ${esc(role.name)}</span>` : ""}</div>
      ${body}${opts.footer || ""}</div>`;
  }

  window.UI = { esc, rich, $, $$, pick, fmtTime, toast, modal, confirmBox, sparkle, shake, hanukkiah, qrSvg, joinUrl, screenUrl, roomParam, demoBanner, act, feedList, itemHtml, sig, C };
})();
