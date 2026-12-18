# LJLA – FIEC Election

Online voting for the LJLA Vanguards class election (President, Vice-President, Social Director), run by the LJLA Independent Electoral Committee (FIEC). The voter site and the admin site are one app: the admin site is at `/admin`.

Everything here runs on free tiers: **Vercel** (hosting), **Supabase** (database) and **Google Cloud** (sign-in with @ljla.academy accounts).

---

## How a vote stays secret

| Step | What is stored | What is *not* stored |
|---|---|---|
| Voter signs in with Google | Nothing new | — |
| Voter collects a code | `voters.code_issued = true`, and a keyed hash of the code in `tokens` | Which code went to which voter, or when |
| Voter signs out and votes with the code | The choices, under a random ballot ID; the code marked as used; a separate random receipt | Voter, code, receipt or time next to the ballot |

So FIEC can see **who has collected a code** (to chase turnout), but nobody, including FIEC and whoever runs the database, can see **how anyone voted**.

**Trade-off to tell voters:** a lost code can't be replaced, because nobody knows which code was theirs. The app shows the code once, with Copy and Download buttons, and asks voters to confirm they've saved it.

## How the election runs

1. **Setup** (admin → *Ballot & settings*, *Voter roll*, *Team*)
   - Set the title, voting open and close times (Lagos time), and the **unopposed threshold**. For example, 50% with "Yes ÷ (Yes + No)".
   - Add the positions and candidates, with a manifesto and an optional photo. Upload any image; it is cropped and shrunk in the browser before saving. A position with one candidate automatically becomes a Yes / No vote.
   - Import the 31 voters: paste or upload `email, full name` rows. Only @ljla.academy addresses are accepted.
   - Add a second **officer**, and **observers** (e.g. one agent per candidate). Observers get read-only access.
2. **Lock & schedule** (Dashboard). One officer requests it and a second officer approves. This freezes the ballot, the roll and the settings, and publishes the candidate list.
3. **Voting** opens and closes on its own at the set times. During voting, the dashboard shows turnout only: results are sealed for everyone. Officers can change the closing time or close early (needs two officers).
4. **After closing**, officers see the provisional result sheet. They can print it or save it as PDF with signature lines, and download the CSV files.
5. **Publish** (two officers). Public results go live at `/results`, along with the receipt checker at `/receipts` and a downloadable anonymous ballot file so anyone can recount.

**Unopposed rule:** the candidate wins only if approval ≥ threshold. FIEC chooses the basis:
- `Yes ÷ (Yes + No)`: abstentions don't count.
- `Yes ÷ all ballots cast`
- `Yes ÷ all eligible voters`: the strictest option.

**Test runs:** after a mock election, go to *Dashboard → Reset the election* (type `RESET`; needs a second officer when two approvals are on). *Reset votes and codes* keeps the ballot and voter roll; *Full reset* clears those too. The team and audit log are always kept. Resetting is blocked while voting is open.

**Ties** between candidates are shown as "Tie: FIEC to resolve under the election rules". Write your tie-break rule into the election rules in advance.

Every admin action goes into a hash-chained **audit log** (admin → *Audit log*). The page re-checks the chain each time it loads and warns if any entry was edited or deleted.

---

## Deploy (about 30 minutes, all free)

### 1. Database: Supabase
1. Create a project at supabase.com (free plan). Region: *West EU* or the closest available one.
2. Go to **Project Settings → Database → Connection string**. Choose **Transaction pooler** and copy the URI, filling in your database password. That is `DATABASE_URL`.
3. You don't need to create any tables: the app creates them, with row-level security switched on, the first time it runs.

> The free plan pauses after 7 days with no activity. Open the site, or the Supabase dashboard, a day before voting to wake it up.

### 2. Google sign-in: Google Cloud
Do this with an LJLA Google Workspace account. Ask the LJLA IT admin if you need to.
1. Go to console.cloud.google.com, create a project called "LJLA FIEC Election" and open **APIs & Services → OAuth consent screen**.
2. Set **User type: Internal**, which limits sign-in to ljla.academy accounts. Use the app name "LJLA – FIEC Election" and upload the logo if you like.
3. Open **Credentials → Create credentials → OAuth client ID → Web application**.
   - Authorised redirect URI: `https://YOUR-SITE.vercel.app/auth/callback`
4. Copy the **Client ID** and **Client secret**.

### 3. Hosting: Vercel
1. Put this folder in a GitHub repository (it can be private). Then go to vercel.com → **Add New Project** → import the repository.
2. Under **Environment Variables**, add:

| Name | Value |
|---|---|
| `APP_URL` | `https://YOUR-SITE.vercel.app` |
| `DATABASE_URL` | from Supabase |
| `SESSION_SECRET` | a long random string: run `openssl rand -base64 48` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from Google Cloud |
| `ALLOWED_DOMAIN` | `ljla.academy` |
| `FIEC_OFFICERS` | the FIEC chair's email, e.g. `chair@ljla.academy` |

3. Deploy. Open `/admin`, sign in as the chair and start setting up.

> **Don't change `SESSION_SECRET` once codes have been issued.** It's used to protect the voting codes, so changing it makes every issued code stop working.

### Before election day
- Run a **mock election** with a few FIEC members on a *preview* deployment, or a second Supabase project, so the real database starts clean.
- Publish the voter roll so students can check they're on it, then lock.
- Share a one-page "How to vote" guide and staff a help desk during voting.

---

## Run it locally

```bash
npm install
cp .env.example .env.local   # set DEV_LOGIN=true and FIEC_OFFICERS=you@ljla.academy
npm run dev
```

Without `DATABASE_URL`, the app uses an embedded Postgres stored in `./.data`. Without Google credentials, it shows a **test sign-in** page instead. That page only exists when `DEV_LOGIN=true` and never in production. Delete `./.data` to start over.

## Project layout

```
app/
  page.tsx               Home: status, countdown, how voting works
  candidates/            Public candidate profiles (after lock)
  claim/                 Sign in, eligibility check, one-time voting code
  vote/                  Code, ballot, review, submit, receipt
  results/, receipts/    Public results, receipt checker (after publish)
  admin/                 Dashboard, setup, voter roll, results, audit log, team
  api/ballot, api/code   Voting endpoints (one atomic transaction per ballot)
  api/export/[kind]      CSV exports
  auth/                  Google sign-in (domain-restricted), test sign-in, sign-out
lib/
  db.ts                  Schema + Postgres (Supabase) / embedded Postgres (local)
  election.ts            Phases, codes, results maths, audit hash chain
  session.ts             Signed session cookie, roles
```
