# Daily Grace

A website for reading the Bible: daily devotionals, reading plans, a streak and a Bible Shelf.
Built with React, TypeScript, Vite, Tailwind and Supabase.

## Run it

1. Install Node.js 22.12 or newer from https://nodejs.org
2. Open this folder in VS Code (File > Open Folder), then open a terminal (Terminal > New Terminal)
3. Make a file named `.env.local` in this folder, with your project's ID and public `anon` key from the Supabase dashboard:

```
VITE_SUPABASE_PROJECT_ID=your-project-id
VITE_SUPABASE_ANON_KEY=your-anon-key
```

4. Run:

```
npm install
npm run dev
```

The site opens at http://localhost:5173 and updates as you save files. Press Ctrl+C to stop it.

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the site while you work |
| `npm run check` | Looks for mistakes in the code |
| `npm run build` | Checks the code and makes the finished site in `dist` |
| `npm run preview` | Opens the finished site to try it |

## Where things are

| File | What it holds |
| --- | --- |
| `src/App.tsx` | Home page, pop-up windows, and which page shows |
| `src/year-plan.tsx` | Today, Plan calendar, Devotional, Progress, and the plan reader |
| `src/bible.tsx` | Bible page |
| `src/custom-plan.tsx` | Make your own plan |
| `src/streak.tsx` | Streak rules and the streak screens |
| `src/progress.ts` | Saves progress in the browser and in the account |
| `src/scripture.ts` | Bible books, reading plans and translations |
| `src/bible-api.ts` | Loads Bible text from the Free Use Bible API |
| `src/devotionals/` | One file for each month, plus `easter.ts` for Holy Week, Easter and Pentecost |
| `src/account.tsx`, `src/sign-in.tsx` | Sign-in |
| `src/*.css` | Styles. Home page colours are at the top of `src/index.css`; the other pages' are at the top of `src/year-plan.css` |
| `.env.local` | Which Supabase project to use. It stays on your computer and is not on GitHub |

To change a devotional, open its month in `src/devotionals/` and find its date, such as `'12-25'`.

## Supabase settings

In the Supabase dashboard, under Authentication:

- Turn on Email and Anonymous sign-ins. Anonymous is what "Continue as guest" uses.
- In the URL settings, add `http://localhost:5173` while you test, and your real address when you launch.
- Connect your own email (SMTP) service before launch. Until then, Supabase only sends emails to members of your own Supabase team.

Progress is saved in each person's Supabase user record, so there are no tables to create.

Never put the `service_role` key or the database password in this project.

## Put it online

Run `npm run build` and host the `dist` folder with any static host, such as Netlify, Vercel or Cloudflare Pages
(build command `npm run build`, output folder `dist`). If the host builds the site from GitHub, add the two `.env.local` settings to its
environment variables first.
