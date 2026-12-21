# Launch setup (about 15 minutes)

Everything happens in the Vercel dashboard for the `forge-214` project, then in the app.

## 1. Database

Vercel project → **Storage** → **Create Database** → **Neon (Postgres)**, free plan, US East. Connect it to Production (and Preview if you want). This adds `DATABASE_URL`. Tables, the six D214 schools, and the lift list are created on every deploy (`scripts/migrate.mjs`).

## 2. Environment variables

| Name | Value |
| --- | --- |
| `SESSION_SECRET` | random string, 32+ characters. Also encrypts the reprintable passwords, so don't change it later or saved passwords can't be shown (they still work). |
| `ADMIN_PASSWORD` | the district admin password. Long and private: it can see and reset everyone. |

Then **Deployments → latest → Redeploy**.

## 3. Load the roster

1. Build the spreadsheet with these columns (see `public/roster-template.csv`):
   `School, Teacher, Period, First Name, Last Name, Gender, Grad Year` and optionally `Weight, Sport`.
   School can be loose ("John Hersey High School", "JHHS"). Period can be "3", "P3", or "Period 3". Gender is M/F or Boy/Girl. Grade (9–12) works in place of Grad Year.
2. Site → **Sign in** → **District admin sign-in** → **Classes** → **Load the roster**.
3. Paste or choose the CSV → **Preview** → check the warnings → **Import**.
4. **Print sign-in slips** for each class (Classes page). One page per class: the coach's own sign-in at the top, cut-apart slips with QR codes below. Passwords can be reprinted any time.

Only first names and the shortest last-name piece that keeps students apart are saved. Re-importing an updated sheet only adds new students.

## 4. Set up the TVs

Open `https://<your-site>/s/hersey/display` in the TV's browser and press F11 (or `f`). Pick the lifts, timing and ticker message in **Settings → TV display**. Add `?only=records`, `?only=recent`, `?only=lifts`, or `?only=totals` to pin one TV to one kind of screen.

## Trying it first

On the dashboard, **Load sample data** adds 48 made-up students under "Sample Coach" (password `sample` for every sample student). Remove it in **Settings → Sample data**.

## Running locally

```
DATABASE_URL=postgres://... SESSION_SECRET=<32+ chars> ADMIN_PASSWORD=test npm run db:migrate && npm run dev
```
After changing `src/db/schema.ts`, run `npm run db:generate` to create a migration.
