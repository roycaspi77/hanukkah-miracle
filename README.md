# מבצע נס חנוכה — Operation Hanukkah Miracle

A co-op escape-room game in Hebrew for 7–8 kids aged 10–16 playing in one room. Each kid uses their own phone, a laptop or projector shows the central screen, and the game master (GM) runs it from a third screen.

- **5 acts**: recruitment → 8 secret files (24 personal puzzles) → investigation room (3 group puzzles) → the 8 candles → victory.
- **28 puzzles** written for the game, each with a story, 3 graded hints and a difficulty level. All answers and explanations are in [ANSWERS.md](ANSWERS.md).
- **Co-op only**: the screens show team progress, with no personal scores. Some puzzles need information from another player's phone. The group puzzles need input from several players, and in the candle finale every player has to type their own letter.
- **No time limit.** The timer is only for atmosphere and can't make the team lose.

## Screens

| Page | Who | What |
|---|---|---|
| `admin.html` | Game master | Create a room (with a GM PIN). Shows the QR code and join link, the players, and controls to start, pause, resume or reset. Lets you open an act by hand, mark a puzzle as solved, send a hint, change the hint quota, reassign roles, send a message from "the Keeper", and see all solutions. |
| `screen.html?room=CODE` | Projector / TV | Lobby with a QR code, the story, a big animated hanukkiah, act timeline, players and their progress, shared findings, group-puzzle boards, the Keeper's messages and the victory screen. |
| `index.html?room=CODE` | Each kid's phone | Join with the room code and a nickname. Each kid gets a role and a personal file, enters answers, gets hints, collects findings and shares them, then plays the group puzzles and the candles. |

## How the game plays

1. **Recruitment.** Each kid who joins gets a random role out of 8: מפענח צפנים, היסטוריון, בלש, מומחה מספרים, חוקר סמלים, מומחה שירים, חוקר מפות, שומר הסודות.
2. **Eight files.** Each kid has 3 puzzles, solved in order.
   - Puzzle 1 gives a *fragment*. Four puzzle-3s depend on another role's fragment: מספרים ← בלש, מפות ← היסטוריון, סמלים ← שירים, מפענח ← שומר הסודות.
   - Puzzle 2 gives an *ancient symbol* with a digit (used in group puzzle 2).
   - Puzzle 3 completes the file. The kid gets a secret letter, a candle clue and a timeline event card. The מפענח also gets the cipher key, and the שומר הסודות gets the encrypted message.
   - Every item has a "שתף עם הקבוצה" button. Shared items show up on the central screen and in the "לוח הצוות" tab on every phone.
3. **Investigation room** opens automatically once all 8 files are done:
   - **ציר הזמן**: put the 8 event cards in order; their letters spell **חשמונאים**.
   - **לוח הקשרים**: match 4 definitions to 4 of the 8 symbols; the code is **9374**.
   - **ההודעה המפוצלת**: the key is with the מפענח and the message is with the שומר הסודות. Decoded, it reads "האור מתחיל בשירה מילת הקוד מקבת", so the answer is **מקבת**.
4. **The 8 candles.** Candles are lit in order from 1 to 8. When it's their turn, the right kid types their own letter on their own phone. A wrong turn means "a gust of wind" and all candles go out. In candle order the letters spell **חג האורים**. The order comes from combining everyone's candle clues with the decoded message.
5. **Victory.** Full hanukkiah, the Keeper's message, the title "שומרי נס החנוכה – צוות 5787", and team stats (puzzles solved, hints used, game time, players who finished).

**Hints:** every puzzle has 3 hint levels, and each hint asks for confirmation first. The team shares a quota of 8 hints, shown on every screen. The GM can raise the quota or send a hint to a stuck kid without using the quota.

**With 7 players** one role is left without a player and becomes an *orphan file*. The first kid to finish their own file is offered to adopt it, and from then on its puzzles, letter and cards are theirs. If nobody adopts it, the GM can mark its puzzles solved, and a late 8th kid who joins takes it automatically.

**Reconnecting:** progress is saved by role, not by device. A kid who reloads or reopens the page is back where they were. On a different phone, they open the same link and pick their name from the list.

## One-time setup (about 10 minutes)

### 1. Firebase (free) — the real-time sync between devices
1. Go to <https://console.firebase.google.com>, click **Add project**, name it (for example `nes-hanukkah`) and turn Analytics off.
2. Go to **Build → Realtime Database → Create database**, pick a location (europe-west1) and choose **Start in locked mode**.
3. In the **Rules** tab, paste the rules below and click **Publish**:
   ```json
   {
     "rules": {
       "rooms": {
         "$code": { ".read": true, ".write": true, ".validate": "$code.length === 4" }
       }
     }
   }
   ```
4. Go to **Project settings (⚙) → General → Your apps → Web (`</>`)**, register an app (no Hosting needed) and copy the `firebaseConfig` object.
5. Paste it into [`docs/js/config.js`](docs/js/config.js) as `window.FIREBASE_CONFIG = { ... };`. Check that `databaseURL` is included.

**Already done for this repo:** Firebase project `nes-hanukkah` (database in europe-west1, rules above) is connected in `config.js`. Add `?local=1` to any page URL to rehearse in local demo mode (every "device" a tab in the same browser), or set the config to `null`.

### 2. GitHub Pages
Push the repo and enable Pages from `main` / `/docs`. The game is then at `https://<user>.github.io/<repo>/`:
- GM: `.../admin.html`
- Central screen: the button on the GM page (or `.../screen.html?room=CODE`)
- Players: scan the QR code shown on the GM page and the central screen

## On the day

1. Open `admin.html` on your device, pick a PIN and create a room.
2. On the projector, click **פתיחת המסך המרכזי**.
3. The kids scan the QR code, type a nickname and see their role card.
4. When 7–8 kids have joined, click **התחלת המשחק**. Have [ANSWERS.md](ANSWERS.md) at hand, or use the solutions panel on the GM page.
5. Tips: remind the kids to say their findings out loud and use the share button. In act 3, have them read their event cards aloud. In act 4, have each kid read their candle clue aloud.

## Editing puzzles

All texts live in [`content/puzzles.py`](content/puzzles.py). After any change, run:

```powershell
python tools/build_content.py
```

The build regenerates `docs/js/content.js` (answers stored as hashes only), `docs/js/solutions.js` (GM only) and `ANSWERS.md`. It also checks that:
- every answer and its spelling variants is accepted, and the listed wrong samples are rejected;
- the timeline spells חשמונאים and the candles spell חג האורים;
- the cipher round-trips, the letter-grid and map paths work, and the puzzle-type and difficulty counts are right.

Answer matching ignores niqqud, spaces, punctuation, final letters, a leading ה, and full vs. defective spelling (ו/י).

## Notes and limits

- Answers are checked on the phone against hashes, so the plain answers never reach the player or screen pages. The GM page loads `solutions.js` separately. A determined teenager with developer tools could still dig through the files; for a party game that's fine.
- The GM PIN only guards the GM page in the browser. The database rules are open per room code, which is enough for a one-evening game. Delete the room from the GM page afterwards.
- Local preview: run `python -m http.server 8775 --directory docs` and open <http://localhost:8775/admin.html>.
