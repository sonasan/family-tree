# Family Tree · Samaj (સમાજ)

An all-3D interactive **Gujarati Banyan Treehouse Village (*Vata Vriksha*)** multiplayer family tree with **Kula Pramukh approvals**, **Google-Doc-style role access**, **personal profiles**, **birthplace (*Gam*) & kinship tracing**, and **full version control with one-click rollback**.

---

## Highlights

- **2D Tree (default view):** A simple chart for viewing and building the family. Select a person to add a parent, spouse, child or sibling, or to remove a wrong link. Generations are worked out from these relationships, and the 3D village takes its generations and left-to-right order from the same chart (`shared/familyChart.ts`). It is drawn the way printed family trees are: one row per generation, a double line for a marriage, children under their own parents with the eldest on the left, and both partners' parents above a couple. Lines are arranged not to cross: a relative who belongs to another family tree, or whose line would have to cross others, appears again as a dashed card under their parents, and clicking it goes to their own card.

- **Profile photos:** Each person can have one photo, shown on their 2D card and profile; initials are shown otherwise. Pictures are cropped to a small square in the browser, which also drops location data. They go through the same approvals and version history as other edits, and only people signed in to that family can load them.

- **Sacred Banyan Grove (*Vat-Van*) & Companion Sub-Trees (*Shakha / Parivar*):**
  - Supports multiple connected family sub-trees (such as in-law *Mosal / Sasural* families or married-off branch families), each growing as its own full 3D Banyan tree with a carved courtyard banner and accent-inlaid *chabutra*, connected across the grove by **glowing wooden-plank & fairy-light Skybridges** and earthen courtyard pathways.
  - Includes a floating **Grove Switcher** to frame the Whole Grove or fly smoothly to any individual Parivar tree, plus **`+ Sub-Tree`** creation (with full Kula Pramukh approvals and version-snapshot rollback).
- **All-3D Living Treehouse World (Three.js):**
  - Every family member inhabits a handcrafted miniature **3D Gujarati Haveli / Jharokha Treehouse** perched on the branches of a sacred Banyan Tree of Life (*Vata Vriksha*)—complete with teak decks & railings, warm amber glowing windows, tiered heritage roofs (*kalash* spires), dangling lanterns, aerial banyan roots (*vad-vayi*), and wooden-plank rope suspension bridges strung with fairy lights connecting married couples.
  - Floating compact heritage nameplates hover cleanly above each roof; clicking any treehouse or nameplate smoothly flies the camera up to that pavilion and opens their Profile Drawer, while kinship traces illuminate golden sap trails along the connecting wooden branches.
- **Old Gujarati Cultural Theme & Roles:**
  - Patola silk & sandstone haveli palette (marigold gold `#D4942A`, sindoor crimson `#9E2A2B`, royal velvet indigo `#140D19`, warm parchment `#FAF3E6`, peacock teal `#1F6E6C`) with `Cinzel`, `Cormorant Garamond`, `Plus Jakarta Sans`, and `Noto Serif Gujarati` (`સમાજ`).
  - **Kula Pramukh** (`કુળ પ્રમુખ` · *Family Admin*): Full stewardship—approves/rejects proposals, manages member roles, toggles strict approval mode, and restores any previous version.
  - **Vansha Lekhak** (`વંશ લેખક` · *Editor*): Can add and link family members directly, or submit through the approval queue when Strict Approval Mode is enabled.
  - **Sadasya** (`સદસ્ય` · *Member · Read-Only*): Explore 2D & 3D views, claim their own personal profile (a Kula Pramukh approves the claim and can unlink the account again) and then update it directly, and submit relative additions/edits for Kula Pramukh approval.
- **Real-Time Multiplayer & Version Control:**
  - Live updates and active viewer/editor presence across browser tabs via **Server-Sent Events (SSE)**.
  - Every direct or approved mutation creates an immutable version snapshot (`v1`, `v2`, ...) with author, timestamp, summary, diff pills (`+Added`, `~Modified`, `-Removed`), and safe non-destructive rollback. Only a Kula Pramukh can see this history.
- **Accounts & Create New Tree:**
  - Sign up with your **Family Code**, name and a password, or create your own private family tree and become its first Kula Pramukh. See [Accounts](#accounts).

---

## Quick Start (Local)

```bash
npm install
npm run dev
```

- **Frontend (Vite):** http://localhost:5173
- **API Server (Express):** http://localhost:4000 (proxied automatically via `/api`)

### Demo Family Code (Pre-Seeded Sample Tree)

On first boot, the server seeds a 4-generation sample Gujarati family (**Desai–Patel Parivar**, spanning Anand, Ahmedabad, Surat, Vadodara, Mumbai, London, and Edison) so you can test every role immediately:

| Role | Gujarati Title | Demo Name | Family Code | Password |
| --- | --- | --- | --- | --- |
| Family Admin | **Kula Pramukh** | Harishbhai Patel | `SAMAJ-1947` | `samaj-demo` |
| Editor | **Vansha Lekhak** | Priya Patel | `SAMAJ-1947` | `samaj-demo` |
| Member (Read-Only + Suggestions) | **Sadasya** | Aarav Patel | `SAMAJ-1947` | `samaj-demo` |

These logins are public, so do not keep real family details in the demo families.

> **Multiplayer test tip:** A browser holds one login at a time, shared by all its tabs. Sign into `SAMAJ-1947` as **Kula Pramukh** in a normal window and as **Sadasya** in a private window to watch live presence, proposal approvals, and version rollbacks sync in real time.

---

## Accounts

- **Signing up:** Anyone with the Family Code can create an account. Every new account is a normal member (Sadasya); only the person who creates a family starts as its Kula Pramukh.
- **Roles:** Only a Kula Pramukh can change them, under Settings, and can make others Kula Pramukh too.
- **Unlinking an account from a person:** A Kula Pramukh can do this under Settings or on the person's profile. Both the account and the person stay.
- **Removing an account:** A Kula Pramukh can do this under Settings. The person is logged out at once, while their place in the tree and their past changes stay. Anyone who has the Family Code can still sign up again as a new member.
- **Forgotten passwords:** A Kula Pramukh makes a one-time password link under Settings and sends it to the person. It lasts 3 days.
- **If the only Kula Pramukh is locked out:** Stop the app and run `npm run reset-link -- PATEL-2026 "Kush Patel" https://your-site.example` on the server, then start it again and open the link.
- **Families from before passwords:** Each existing Kula Pramukh chooses "Set a password with your Admin PIN" on the login page once. Everyone else needs a password link from them. Editor PINs are gone.
- **Logins** last 30 days in a cookie that page scripts cannot read. Passwords are stored hashed, and 10 wrong tries lock an account's login for 15 minutes. Serve the site over HTTPS.
- **Email** is not used. To add it later, give `UserCredentials` in `shared/types.ts` an email field and send the same password links by email.

---

## Scripts

```bash
npm run dev        # Start Express API + Vite frontend together
npm test           # Run Vitest unit & API integration tests
npm run build      # Typecheck + build server (dist-server/) & frontend (dist/)
npm start          # Serve production build (API + static frontend)
```

---

## Architecture & Deployment Notes

- `shared/` — Shared TypeScript domain types, 2D family chart, the 3D layout generated from it, BFS kinship path finder (with Gujarati kinship labels), and immutable mutation/diff reducer.
- `server/` — Express 5 + TypeScript REST API, SSE multiplayer presence/sync hub, and atomic JSON file persistence (`server/data/store.json`, with profile photos in `server/data/photos/`; both gitignored, so back up the whole folder).
- `src/` — React 19 + Vite + Tailwind CSS v4 + Three.js frontend.
- **Cloud Deployment:** Ready for **Render**, **Railway**, or **Fly.io** (`npm run build` then `npm start`, honoring `process.env.PORT`). For multi-instance cloud hosting, `server/store.ts` can be backed by Postgres/Supabase by swapping its load/persist layer.

## Flagship Super-Grove & Heritage Features

- **Dynamic Day / Night Cycle (*Usha · Divas · Sandhya · Ratri*):** Custom shader Sky Dome with arcing Sun and Crescent Moon, ACES Filmic lighting, dynamic treehouse window & lantern glow, starfield, and drifting golden fireflies — switchable between **Dawn**, **Day**, **Sunset**, **Night**, and **Auto** cycle in the 3D HUD.
- **3D Porch Character Customizer:** Customize every member's miniature 3D porch character (skin tone, Gujarati attire — *Kurta, Saree, Lehenga, Sherwani, Modern*, Patola outfit & dupatta colors, hair & *Paghdi* turban, glasses, facial hair, *Bindi/Tilak*, and porch accessories like a *Chai* cup, marigold garland, book, or glowing *Diya*) with live SSE multiplayer sync and version control.
- **Parivar Atlas & Smriti Memorial Diya:** Click **Atlas** in the top bar for family-wide statistics, clickable top ancestral *Gams* and diaspora cities, upcoming birthdays & anniversaries, and a decade-by-decade generational timeline. Honored ancestors display a glowing **Smriti Memorial Diya** (*સમૃતિ દીવો*) and golden halo on their 3D porch.
- **500+ Member Super-Grove Scale, Interconnected Root Network (*Mool-Jal*) & Top-Down Map:** GPU-instanced 3D rendering, radial terraced canopy layout, expanding concentric grove rings, luminous interconnected surface roots linking every companion tree back to the central Root Heart, and a one-click **Top-Down Map** aerial camera shot.
- **Pre-Seeded Demos:**
  - `SAMAJ-1947` — Cozy 3-tree, 25-member **Desai–Patel Parivar**.
  - `SAMAJ-500` — Flagship 10-tree, 500-member, 6-generation **Grand Charotar Super-Samaj** (log in as Harishbhai Patel).
