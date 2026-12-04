# -*- coding: utf-8 -*-
"""Build docs/js/content.js (public, answers hashed) and docs/js/solutions.js (GM only)
from content/puzzles.py, and self-test every answer.

Run:  python tools/build_content.py
"""
import hashlib
import json
import os
import re
import runpy
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = runpy.run_path(os.path.join(ROOT, "content", "puzzles.py"))

SALT = "nes-hanukkah-5787:"
ALPH = "אבגדהוזחטיכלמנסעפצקרשת"
FINALS = {"ך": "כ", "ם": "מ", "ן": "נ", "ף": "פ", "ץ": "צ"}
KBD = {"ק": "e", "ר": "r", "א": "t", "ט": "y", "ו": "u", "ן": "i", "ם": "o", "פ": "p",
       "ש": "a", "ד": "s", "ג": "d", "כ": "f", "ע": "g", "י": "h", "ח": "j", "ל": "k",
       "ך": "l", "ף": ";", "ז": "z", "ס": "x", "ב": "c", "ה": "v", "נ": "b", "מ": "n",
       "צ": "m", "ת": ",", "ץ": "."}


# ---------------------------------------------------------------- normalization (mirror of engine.js)
def norm(s):
    s = re.sub("[֑-ׇ]", "", s or "").lower()
    s = "".join(FINALS.get(ch, ch) for ch in s)
    return re.sub("[^א-ת0-9a-z]", "", s)


def skel(n):
    return n[:1] + re.sub("[וי]", "", n[1:]) if n else n


def keys(s):
    n = norm(s)
    out = {skel(n)}
    if n.startswith("ה") and len(n) > 2:
        out.add(skel(n[1:]))
    return {k for k in out if k}


def h(pid, k):
    return hashlib.sha256((SALT + pid + "|" + k).encode("utf-8")).hexdigest()[:24]


def hashes(pid, answers):
    return sorted({h(pid, k) for a in answers for k in keys(a)})


def matches(pid, text, hs):
    return any(h(pid, k) in hs for k in keys(text))


# ---------------------------------------------------------------- ciphers
def plain_letters(w):
    return [FINALS.get(ch, ch) for ch in w]


def atbash(w):
    return "".join(ALPH[21 - ALPH.index(ch)] if ch in ALPH else ch for ch in plain_letters(w))


def ordinal(w):
    return " - ".join(str(ALPH.index(ch) + 1) for ch in plain_letters(w) if ch in ALPH)


def kbd(w):
    return "".join(KBD[ch] for ch in w)


def shift3(t):
    return "".join(ALPH[(ALPH.index(ch) + 3) % 22] if ch in ALPH else ch for ch in plain_letters(t))


def unshift3(t):
    return "".join(ALPH[(ALPH.index(ch) - 3) % 22] if ch in ALPH else ch for ch in t)


def fill(text):
    def rep(m):
        fn, arg = m.group(1), m.group(2)
        return {"ATBASH": atbash, "KBD": kbd, "ORD": ordinal, "SHIFT3": shift3}[fn](arg)
    return re.sub(r"\{(ATBASH|KBD|ORD|SHIFT3):([^}]*)\}", rep, text)


# ---------------------------------------------------------------- visuals (SVG / HTML)
GOLD = "#e8c25a"


def flame(x, base):
    """a solid candle flame whose bottom sits at y=base"""
    return (f'<path d="M{x} {base-22} C {x+7} {base-12}, {x+6} {base-2}, {x} {base} C {x-6} {base-2}, {x-7} {base-12}, {x} {base-22} Z" fill="#ff9a2e"/>'
            f'<path d="M{x} {base-14} C {x+3} {base-8}, {x+3} {base-3}, {x} {base-2} C {x-3} {base-3}, {x-3} {base-8}, {x} {base-14} Z" fill="#fff3b0"/>')


def svg_hanukkiot():
    parts = ['<svg viewBox="0 0 600 260" class="vis" role="img" aria-label="שלוש חנוכיות על אדן חלון">',
             '<defs><radialGradient id="fl" cx="50%" cy="60%" r="60%"><stop offset="0" stop-color="#fff6c0"/>'
             '<stop offset=".45" stop-color="#ffb43a"/><stop offset="1" stop-color="#ff6a00" stop-opacity="0"/></radialGradient></defs>',
             '<rect x="0" y="0" width="600" height="260" rx="14" fill="#0b1430"/>',
             '<rect x="18" y="14" width="564" height="190" rx="8" fill="#101d45" stroke="#2a3a6e"/>',
             '<line x1="210" y1="14" x2="210" y2="204" stroke="#2a3a6e" stroke-width="4"/><line x1="390" y1="14" x2="390" y2="204" stroke="#2a3a6e" stroke-width="4"/>',
             '<rect x="0" y="210" width="600" height="18" fill="#5a3b1c"/>']
    for hx in (40, 220, 400):
        parts.append(f'<rect x="{hx}" y="196" width="160" height="14" rx="3" fill="{GOLD}"/>')
        parts.append(f'<rect x="{hx+74}" y="120" width="12" height="78" fill="{GOLD}"/>')
        slots = [hx + 8 + i * 18 for i in range(4)] + [hx + 98 + i * 18 for i in range(4)]
        for i, sx in enumerate(slots):
            parts.append(f'<rect x="{sx}" y="172" width="14" height="26" rx="2" fill="#b8902e"/>')
            if i >= 4:  # 4 lit candles on the right side
                parts.append(f'<rect x="{sx+3}" y="146" width="8" height="28" rx="2" fill="#f3efe4"/>')
                parts.append(flame(sx + 7, 146))
        # shamash, raised
        parts.append(f'<rect x="{hx+71}" y="112" width="18" height="10" rx="2" fill="#b8902e"/>')
        parts.append(f'<rect x="{hx+76}" y="84" width="8" height="30" rx="2" fill="#f3efe4"/>')
        parts.append(flame(hx + 80, 84))
    parts.append("</svg>")
    return "".join(parts)


def svg_seal():
    return ('<svg viewBox="0 0 320 300" class="vis" role="img" aria-label="פך שמן עם חותם">'
            '<rect width="320" height="300" rx="14" fill="#0b1430"/>'
            '<path d="M120 60 h80 v30 q50 30 50 100 q0 80 -90 90 q-90 -10 -90 -90 q0 -70 50 -100z" fill="#8a5a2b" stroke="#c9945a" stroke-width="3"/>'
            '<rect x="112" y="48" width="96" height="16" rx="4" fill="#6b4420"/>'
            '<circle cx="160" cy="185" r="62" fill="#8f1d1d" stroke="#5c0f0f" stroke-width="6"/>'
            '<circle cx="160" cy="185" r="50" fill="none" stroke="#c94a4a" stroke-width="2" stroke-dasharray="4 4"/>'
            '<g transform="translate(160 200) scale(-1 1)">'
            '<text x="0" y="0" text-anchor="middle" font-size="44" font-weight="700" fill="#f2c6a0" '
            'font-family="Frank Ruhl Libre, David, serif" direction="rtl" unicode-bidi="bidi-override">טהור</text></g>'
            '</svg>')


def svg_star():
    import math
    cx, cy, r = 150, 150, 120
    def tri(rot):
        pts = []
        for k in range(3):
            a = math.radians(rot + 120 * k)
            pts.append(f"{cx + r * math.sin(a):.1f},{cy - r * math.cos(a):.1f}")
        return " ".join(pts)
    return ('<svg viewBox="0 0 300 300" class="vis" role="img" aria-label="מגן דוד">'
            '<rect width="300" height="300" rx="14" fill="#0b1430"/>'
            f'<polygon points="{tri(0)}" fill="none" stroke="{GOLD}" stroke-width="6" stroke-linejoin="round"/>'
            f'<polygon points="{tri(60)}" fill="none" stroke="{GOLD}" stroke-width="6" stroke-linejoin="round"/>'
            '</svg>')


MAP_GRID = [
    ["ק", "ל", "ש", "ע", "ט"],
    ["ד", "נ", "מ", "צ", "ב"],
    ["פ", "ו", "★", "ג", "ס"],
    ["ז", "ר", "ה", "ת", "א"],
    ["ח", "י", "כ", "ש", "ל"],
]
MAP_PATH = ["N", "W", "S", "S", "E"]


def html_mapgrid():
    star_cls = ' class="star"'
    rows = "".join("<tr>" + "".join("<td" + (star_cls if c == "★" else "") + ">" + c + "</td>" for c in row) + "</tr>"
                   for row in MAP_GRID)
    compass = ('<div class="compass"><span class="n">צפון</span><span class="w">מערב</span>'
               '<span class="c">✦</span><span class="e">מזרח</span><span class="s">דרום</span></div>')
    return f'<div class="mapvis"><table class="lgrid" dir="ltr">{rows}</table>{compass}</div>'


def walk_map():
    r, c = 2, 2
    out = ""
    for d in MAP_PATH:
        r += {"N": -1, "S": 1}.get(d, 0)
        c += {"W": -1, "E": 1}.get(d, 0)
        out += MAP_GRID[r][c]
    return out


VISUALS = {"hanukkiot": svg_hanukkiot, "seal": svg_seal, "star": svg_star, "mapgrid": html_mapgrid}


# ---------------------------------------------------------------- build
def main():
    errors = []
    roles = C["ROLES"]
    role_ids = [r["id"] for r in roles]
    content = {
        "salt": SALT,
        "team": C["TEAM_TITLE"],
        "types": C["TYPES"],
        "diff": C["DIFF"],
        "story": C["STORY"],
        "roles": roles,
        "candleWord": C["CANDLE_WORD"],
        "candles": {k: {"pos": v[0], "letter": v[1], "clue": v[2]} for k, v in C["CANDLES"].items()},
        "events": {k: {"pos": v[0], "letter": v[1], "text": v[2]} for k, v in C["EVENTS"].items()},
        "artifacts": {k: {"sym": v[0], "name": v[1], "digit": v[2]} for k, v in C["ARTIFACTS"].items()},
        "g3": {"key": C["G3_KEY_TEXT"], "cipher": shift3(C["G3_PLAIN"]), "plain": C["G3_PLAIN"]},
        "puzzles": {},
        "group": {},
    }
    sols = {}
    counts = {"type": {}, "diff": {}}

    for rid in role_ids:
        plist = []
        for i, p in enumerate(C["PUZZLES"][rid]):
            pid = p["id"]
            hs = hashes(pid, p["answers"])
            for a in p["answers"]:
                if not matches(pid, a, hs):
                    errors.append(f"{pid}: answer {a!r} does not match")
            for w in p.get("wrong_samples", []):
                if matches(pid, w, hs):
                    errors.append(f"{pid}: wrong sample {w!r} MATCHES")
            if len(p["hints"]) != 3:
                errors.append(f"{pid}: needs 3 hints")
            counts["type"][p["type"]] = counts["type"].get(p["type"], 0) + 1
            counts["diff"][p["diff"]] = counts["diff"].get(p["diff"], 0) + 1
            rw = dict(p["reward"])
            if rw["kind"] == "artifact":
                a = C["ARTIFACTS"][rid]
                rw.update(title="סמל עתיק", sym=a[0], name=a[1], digit=a[2],
                          text=f"מצאתם סמל: {a[0]} {a[1]} — ועליו חרוטה הספרה {a[2]}.")
            elif rw["kind"] == "secret":
                cd = C["CANDLES"][rid]
                ev = C["EVENTS"][rid]
                rw.update(title="חלק מהסוד", letter=cd[1], clue=cd[2], event={"letter": ev[1], "text": ev[2]})
            vis = p.get("visual")
            plist.append({
                "id": pid, "n": i + 1, "type": p["type"], "diff": p["diff"], "title": p["title"],
                "story": fill(p["story"]), "text": fill(p["text"]),
                "visual": VISUALS[vis]() if vis else None,
                "hints": p["hints"], "needs": p.get("needs"), "reward": rw, "h": hs,
            })
            sols[pid] = {"answer": p["answers"][0], "alts": p["answers"][1:], "explain": p["explain"],
                         "title": p["title"], "role": rid}
        content["puzzles"][rid] = plist

    for gid, g in C["GROUP"].items():
        hs = hashes(gid, g["answers"])
        for a in g["answers"]:
            if not matches(gid, a, hs):
                errors.append(f"{gid}: answer {a!r} does not match")
        for w in g.get("wrong_samples", []):
            if matches(gid, w, hs):
                errors.append(f"{gid}: wrong sample {w!r} MATCHES")
        content["group"][gid] = {k: g[k] for k in ("title", "type", "diff", "story", "text", "hints")}
        content["group"][gid]["h"] = hs
        sols[gid] = {"answer": g["answers"][0], "alts": g["answers"][1:], "explain": g["explain"], "title": g["title"]}

    # ---- consistency checks
    ev_word = "".join(v[1] for v in sorted(C["EVENTS"].values()))
    if norm(ev_word) != norm(C["GROUP"]["g1"]["answers"][0]):
        errors.append(f"timeline letters spell {ev_word}")
    cw = "".join(v[1] for v in sorted(C["CANDLES"].values()))
    if norm(cw) != norm(C["CANDLE_WORD"]):
        errors.append(f"candle letters spell {cw}")
    if C["EVENTS"]["historian"][0] != C["CANDLES"]["historian"][0]:
        errors.append("historian candle must equal his event position")
    if unshift3(shift3(C["G3_PLAIN"])) != "".join(plain_letters(C["G3_PLAIN"])):
        errors.append("shift cipher round trip failed")
    if not C["G3_PLAIN"].endswith(C["GROUP"]["g3"]["answers"][0]):
        errors.append("g3 code word must end the message")
    g2 = "".join(str(C["ARTIFACTS"][r][2]) for r in ("maps", "detective", "symbols", "historian"))
    if g2 != C["GROUP"]["g2"]["answers"][0]:
        errors.append(f"g2 digits {g2}")
    if walk_map() != "מנורה":
        errors.append(f"map path gives {walk_map()}")
    grid = C["PUZZLES"]["keeper"][0]["reward"]["grid"]
    coords = [(1, 2), (2, 1), (2, 3), (3, 1), (3, 3)]
    got = "".join(grid[r - 1][c - 1] for r, c in coords)
    if norm(got) != norm("ערך נס"):
        errors.append(f"keeper grid gives {got}")
    if set(content["candles"]) != set(role_ids) or set(content["events"]) != set(role_ids):
        errors.append("every role needs a candle and an event")

    want_types = {"logic": 4, "cipher": 4, "math": 3, "history": 3, "image": 3, "song": 3, "anagram": 2, "multi": 2}
    want_diff = {"easy": 6, "medium": 13, "hard": 5}
    if counts["type"] != want_types:
        errors.append(f"type mix {counts['type']}")
    if counts["diff"] != want_diff:
        errors.append(f"difficulty mix {counts['diff']}")

    if errors:
        print("BUILD FAILED:")
        for e in errors:
            print("  -", e)
        sys.exit(1)

    out_dir = os.path.join(ROOT, "docs", "js")
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "content.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// GENERATED by tools/build_content.py — do not edit.\n")
        f.write("window.CONTENT = " + json.dumps(content, ensure_ascii=False, indent=1) + ";\n")
    with open(os.path.join(out_dir, "solutions.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write("// GENERATED — game-master only. Not loaded by the player or screen pages.\n")
        f.write("window.SOLUTIONS = " + json.dumps(sols, ensure_ascii=False, indent=1) + ";\n")
    # printable answer sheet for the game master
    md = ["# מבצע נס חנוכה — דף תשובות למנחה", "", "**לא להראות לשחקנים.**", ""]
    for rid in role_ids:
        role = next(r for r in roles if r["id"] == rid)
        cd, ev = C["CANDLES"][rid], C["EVENTS"][rid]
        md += [f"## {role['icon']} {role['name']}", "",
               f"נר {cd[0]} · אות **{cd[1]}** · קלף אירוע {ev[0]} (אות {ev[1]})", ""]
        for p in C["PUZZLES"][rid]:
            need = f" · צריך מידע מ{next(r['name'] for r in roles if r['id'] == p['needs'])}" if p.get("needs") else ""
            md += [f"**{p['title']}** ({C['TYPES'][p['type']]}, {C['DIFF'][p['diff']]}{need}) — תשובה: **{p['answers'][0]}**",
                   f"  {p['explain']}", ""]
    md += ["## חידות קבוצתיות", ""]
    for gid, g in C["GROUP"].items():
        md += [f"**{g['title']}** — תשובה: **{g['answers'][0]}**", f"  {g['explain']}", ""]
    md += [f"הודעת הצופן המלאה: {C['G3_PLAIN']}", f"ההודעה המוצפנת: {shift3(C['G3_PLAIN'])}", ""]
    with open(os.path.join(ROOT, "ANSWERS.md"), "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(md))

    print("OK:", sum(len(v) for v in content["puzzles"].values()), "personal +", len(content["group"]), "group puzzles")
    print("types", counts["type"])
    print("diff ", counts["diff"])
    print("g3 cipher:", content["g3"]["cipher"])


if __name__ == "__main__":
    main()
