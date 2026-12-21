# Forge 214

Weight room tracking for High School District 214: max testing, automatic PR detection, record boards, and a full-screen display for the fitness center TVs. Built to replace TeamBuildr, starting at John Hersey High School and ready for all six D214 schools.

The product name lives in one place: `APP_NAME` in `src/lib/config.ts`.

## What it does

- **Sign-in exactly like the 214 stock sim.** Pick school → "I'm a student / I'm a coach" → coach → class → name → password. Generated passwords like `bluefox27`, printable sign-in slips with QR codes, a district admin password set in Vercel, and login rate limits.
- **Student privacy.** Only first names and the shortest piece of the last name that keeps names apart at the school are stored ("Jack M.", or "Jack Mi." and "Jack Ma."). Full last names are never saved. Boards and TVs show the same short names.
- **Coaches** log results for a whole class on one sheet (PRs light up as you type), see every student's PR history and progress, and manage their classes, passwords and slips.
- **Students** sign in to see their PRs, progress charts, and where they rank at their school and in their grad class.
- **Record boards** by lift with filters for grade at time of test, weight class and season, plus school records and a Squat + Bench + Clean power total (1,000 lb club for boys, 500 for girls).
- **TV display** at `/s/<school>/display`: rotating screens for recent PRs, school records, top 10 boys and girls per lift, and the power total, with a ticker and clock. Refreshes itself every two minutes and keeps the screen awake.
- **Multi-school.** Each school has its own colors, logo, roster, boards and TV display. The district admin can switch between schools.

## Stack

Next.js 16 (App Router, server actions), Tailwind CSS 4, Drizzle ORM, Postgres (Neon on Vercel). See `SETUP.md` to launch.
