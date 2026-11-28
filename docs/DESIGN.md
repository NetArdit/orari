# Orari design direction (2026-11 redesign)

## Product and users
Orari is a study planner: the user says what to learn, until when and when they are free; the server and an AI model produce dated study sessions; the user marks sessions Done / Partly / Skipped, sees Today and the Week, reviews the week, gets reminders, exports a calendar file. Plans live on the device (IndexedDB); accounts are optional and may be disabled on the server. Users are students, mostly on a phone, some on a laptop.

## Identity: a printed timetable
Cool paper, near-black ink, hairline rules, ONE indigo accent, hours set in a monospaced face like a departure timetable. Structure comes from rules and alignment, not from stacks of cards. No gradients, glass, blobs, emoji or decorative imagery. One light mode (paper) and one dark mode (night board); both share layout, type and shape. The stored `layoutStyle` value is kept for compatibility but no longer changes layout.

## Tokens (source of truth: `client/src/styles.css`)
- Colour (light / dark): page, surface, raised, sunk, line, control (3:1 edge for inputs), text, muted, accent + on-accent + accent-wash, semantic ok / warn / bad each with a wash, five session-kind colours (each also has a distinct shape: circle, square, diamond, half-round, triangle). Contrast of every text and control pair is enforced by `client/src/contrast.test.ts` (text 4.5:1, control and state edges 3:1).
- Type: system fonts only (no font files). Display and text: Segoe UI Variable / system-ui. Time and labels: Cascadia Mono / ui-monospace. Scale: label 12 (uppercase, +0.08em), small 13, body 15, lead 16-18, h2 20-24, h1 28 (mobile) / 36 (sm+), time figure 36. Minimum body text 13.
- Spacing: Tailwind 4 px scale; page gutter 16 / 32 / 48 (mobile / md / lg); gap between blocks 24; row padding 16.
- Radii: 4 (tags, notices), 8 (controls, panels), 12 reserved. No pill shapes.
- Elevation: none. Panels are 1 px `line` borders on `raised`; `shadow-raised` only for the active settings tab.
- Heights: controls 44 px minimum (mobile target size), mobile bottom nav 64 px, mobile header 56 px.
- Motion: 160 ms fade/translate on new rows, disabled under prefers-reduced-motion. No other animation.

## Shell and navigation
- Mobile (< 768): sticky top bar with wordmark, fixed bottom tab bar (icon + label, 5 items, safe-area aware, 3 px accent bar on the current item).
- Tablet and desktop (>= 768): sticky left sidebar (216 px, 256 px at lg) with wordmark and the same 5 items; content column to the right. Same `<nav aria-label="Main">` element in both layouts.
- Skip link, focus moved to `<main>` after each route change (unchanged), 3 px accent focus ring everywhere.

## Pages (real URLs already existed, so no routing change)
`/app/` Today, `/app/week`, `/app/new-plan`, `/app/plans`, `/app/plans/:id`, `/app/plans/:id/sessions/:sid`, `/app/settings`, `/app/sign-in`, `/app/sign-up`, `/app/forgot`, `/app/reset`, `/app/verify`, and a not-found page. Decision: the existing History-API router with these distinct URLs is kept as is.
- Today: header with date, two columns from lg (agenda left; next-session panel and Done/Missed/Ahead strip right); single column on mobile with the next session first.
- Week: one row per day (date column + session list), today ruled in accent; replaces the cramped 7-column grid, which could not hold the 44 px marks.
- Session rows are table-like (time column in mono, kind shape + word, title link, marks) separated by hairlines inside one bordered panel.
- Notices carry a 4 px left rule in the semantic colour plus a title; never colour alone.

## Avoided on purpose
Card grids of equal tiles, gradients, glassmorphism, blobs, emoji UI, decorative icons without a label, fake controls, text under 12 px.
