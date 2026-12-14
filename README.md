# ⛳ BOATs Invitational

A small mobile-friendly site for planning the annual golf trip. It's plain HTML/CSS/JS with no build step. It's hosted on GitHub Pages and stores data in Firebase (Firestore, plus name + password sign-in for the captains).

## Phases

| Phase | Status | What it does |
|---|---|---|
| 1. Planning | **Built** | Welcome flow, roster, two-round survey, results, Office controls |
| 2. Booking | Placeholder | Booking checklist, cost per person |
| 3. Tracking | Placeholder | Itinerary, arrivals, pairings/teams, scoring & bets, trip history |

## How Phase 1 flows

```
Warming up → Round 1: Big Survey → Picking finalists → Round 2: Finals vote → Final call → Locked in → (Phase 2) Booking → (Phase 3) Trip time
```

1. **Warming up.** The Captain imports the roster, checks the date windows and location list, and sets a Round 1 deadline. Friends can preview the survey.
2. **Round 1.** Everyone picks their name (no login) and fills out the full survey (`js/survey.js`):
   - *Basics:* are you in, handicap
   - *When:* availability for each Thu–Sun weekend in June–July 2027, acceptable trip lengths (2/3/4 nights), Thu vs Fri departure
   - *Where:* interest in Midwest / Southeast / fly-to, pick from the starter list, nominate a spot, drive vs fly, max drive time
   - *Email 🔒 (required, everyone incl. RSVPs):* stored with the private budget answers. Only co-captains see the list, on Results → Round 1, with a copy-all button.
   - *Money 🔒:* budget brackets for lodging, golf, travel, food & fun. **Private**: only the Captain and co-captains see individuals; everyone else sees anonymous totals
   - *Golf:* rounds per day, course quality vs value, walk vs ride
   - *Off the course:* house/resort/hotel, sleeping arrangements, extras, hot takes
3. **Picking finalists.** The Captain closes Round 1. The Admin page ranks date windows (✅ = 2, 🤔 = 1) and locations (number of picks). The Captain checks 2–3 of each.
4. **Round 2.** Everyone ranks the finalists (a date can be marked "can't make it") and says whether they're committed.
5. **Locked in.** The Captain picks the winning dates and location, adds a note (e.g. "3 nights, leave Thursday"), and the home page shows it.

The Admin page also shows who hasn't answered, with a copy-paste nudge message for the group chat.

## Membership

Tiers are a **backend detail only**. Everyone sees one alphabetical roster, the same-looking survey and the same results, with no categories, badges or rank anywhere.

| Tier (hidden) | Who | Survey | Results | Controls |
|---|---|---|---|---|
| Captain | Schro | Full vote; breaks ties after co-captains | Everything, incl. budgets and emails | All |
| Co-Captains | D, Co, Gnome, Jrob | Full vote; break ties first | Everything, incl. budgets and emails | None |
| Voting Members | Estas, Ling, Riles | Full vote | Public results | None |
| Non-Voting Members | Bo, Coach, Loge, anyone added later | Short survey (in?, email, dates); never counted in the vote | Public results | None |

- **What the group sees:** no tiers anywhere. Public results show everyone's "Are you in?" and date answers; the vote counts and the non-voting RSVP panel are organizers-only. Public tie tags just say "Tie".
- **Organizers** (Captain + co-captains) sign in from the "Organizer login" link and see voter-only counts, individual budgets, emails and tie-break details.
- **Tie-breaks:** every vote counts the same. Tied options are decided by the co-captains' votes, then the Captain's.
- **Changing a tier:** the Captain edits a card's *Membership* in Office → Roster & membership. Starting tiers live in `DEFAULT_TIERS` in `js/survey.js`.
- **Card edits:** open to everyone (honor system), logged for the Captain to revert.
- **Guard rails:** members can save and change answers but can't delete them, and the rules cap text lengths and refuse unexpected fields.
- **Sign-in:** friends just pick their name. The Captain and co-captains sign in from the "Organizer login" link with a name and password (setup step 3).

## Captain modes

When signed in as Captain, the switch at the top has three modes:
- **Admin:** the Captain's Office with all controls.
- **Member:** the app as a voting member sees it. You answer the survey as Schro, with no controls or budgets showing.
- **Demo:** a sandbox with fake answers, saved only in your browser; the real trip is never touched. Use *View as* to see the app as any person (e.g. Bo as a non-voter), *+ Fake answers* to fill the current round, and *Reset* to start over.

## Install on a phone

Open the site in Safari (iPhone) or Chrome (Android). Tap Share → **Add to Home Screen** (iPhone), or menu → **Install app** (Android). It opens full-screen with its own icon, with no browser bar and no zoom.

## Roster privacy

The repo is public, so the roster bios are **not** in the code. They live in Firestore. `private/roster.seed.json` (git-ignored) holds the starting roster and joke stats. Import it once from Office → Roster & membership → *Import roster JSON*. Use *Export roster JSON* to back it up.

**Photos:** edit a card and set *Photo URL* to any image link, or add the file to the repo at `img/players/<id>.jpg` and set the URL to that path (ids: schro, gnome, co, d, ling, bo, estas, coach, jrob, loge, riles). Files in `img/` are public on GitHub.

## Setup (one time, ~15 minutes)

1. **Firebase project.** Go to [console.firebase.google.com](https://console.firebase.google.com), add a project (Analytics not needed).
2. **Firestore.** Build → Firestore Database → Create database (production mode). Then open the *Rules* tab, paste in `firestore.rules`, and Publish. **Re-paste and Publish whenever `firestore.rules` changes**: the site doesn't deploy rules on its own.
3. **Captain logins.** Go to Security → Authentication → Get started → Sign-in method, and enable **Email/Password**. Then open the Users tab → **Add user** for each captain:
   - Email: `<name>@<your authDomain>`, all lowercase, e.g. `schro@boats-invitational.firebaseapp.com`, `d@…`, `gnome@…`, `co@…`. No real email is needed; nothing is ever sent.
   - Password: at least 6 characters.
   - On the site they sign in with just the name (`Schro`) and that password.
4. **Web app config.** Project settings → Your apps → Web (`</>`) → register. Copy `apiKey`, `authDomain`, `projectId` and `appId` into `js/config.js`. (These keys are meant to be public; the rules are what protect the data.)
5. **GitHub Pages.** In the repo, go to Settings → Pages → Deploy from a branch → `main` / root. The site will be at `https://ashroll-jpg.github.io/golf/`.
6. **Give the logins their roles.** In Authentication → Users, copy each user's **User UID**. In Firestore → Data, create collection `roles`. Add one document per captain: Document ID = that UID, string field `role` = `captain` (you) or `cocaptain` (D, Gnome, Co). (Signing in before this step also shows your UID.)
7. **Import the roster** (Office → Roster & membership), set the Round 1 deadline, click **Round 1**, and send the link to the group chat.

Until step 4 is done, the site runs in **demo mode**: everything works, but data is saved only in your own browser. Good for clicking around.

## Local preview

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

- `index.html`, `css/style.css`: shell and styles
- `js/survey.js`: **what we survey** (questions, stages, default dates/locations). Edit this file to change questions
- `js/app.js`: pages (home, roster, survey, results, trip, admin)
- `js/store.js`: data layer (Firestore or demo localStorage)
- `js/config.js`: trip name and Firebase config
- `firestore.rules`: database security rules

## Releasing changes

Browsers keep saved copies of the site's files. Every release bumps the `?v=` number on file loads in `index.html`, `js/app.js` and `js/store.js` (all the same number), so phones download the new files instead of mixing old and new.
