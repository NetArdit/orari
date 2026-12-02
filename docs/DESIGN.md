# Orari design, v2: "the day as a rail"

Status: implemented on branch `redesign/studyflow-2026-11` (second attempt; the first, a "printed timetable" restyle with a sidebar, was rejected by the product owner as not a redesign). This file replaces its content.

## 1. Inventory (what must keep working)

### Routes (History API, base `/app`; unchanged, `client/src/router/routes.ts`)
`/app/` Today · `/app/week` (alias `/orari`) · `/app/new-plan` (alias `/plan-i-ri`) · `/app/plans` · `/app/plans/:id` · `/app/plans/:id/sessions/:sid` · `/app/settings` (alias `/une`) · `/app/sign-in` (`/hyr`) · `/app/sign-up` · `/app/forgot` (`/harrova`) · `/app/reset#token=` · `/app/verify#token=` · any other path: not found. Focus moves to `<main>` after each route change; skip link; document title per route.

### Journeys and functions
- First start: IndexedDB opened, legacy single-page data migrated once, plan store loaded, account state asked in the background.
- Today: today's agenda in time order, next/in-progress session, done/missed/ahead counts, streak, in-app reminders (due and missed, Open, Snooze 5/10/15 with a cap), save-error notice, "you missed sessions" with Rearrange the plan (AI replan flow: idle, working with Stop, failed with Try again/Close and account recovery link, done with counts).
- Marking a session Done / Partly / Skipped; pressing the chosen mark again clears it; persisted on the device; reverted with a notice if saving fails.
- Week: previous / this / next week, seven days, sessions per day, weekly review (counts, confirmed minutes, per-plan, suggestions with Show me / Change the limit / Dismiss, daily limit input).
- New plan: free-text step (2000 chars, AI parse with Stop, failure with retry-after and account recovery), automatic creation when the parse is complete, otherwise the editable form (subject, material, goal, kind, difficulty, from/until, session length, weekly availability per day unset/study/rest with time windows, busy commitments with days, dates without study, energy by part of day), field-level server errors, creating state with Stop, redirect to the created plan, the notice about the outside AI service.
- Plans: list with progress, unreadable-plans notice, empty state. Plan: progress, Rearrange, calendar reminder choice + .ics download + export status text (not created / out of date / reminder changed), delete with confirmation, strategy and explanations, warnings, reschedule proposal with diff (apply, Not now with one-day cooldown), sessions by day, draft panel (violations, warnings, study limits, session editing with autosave and status, Publish, Create again, Reject and delete).
- Session: kind, state, date and time, goal, tasks, material, marks, back to the plan; not-found states.
- Settings: Account (signed-out links, summary, unconfirmed-e-mail notice with resend, change name / e-mail / password), Reminders (lead time presets and custom, quiet hours, daily cap, details toggle, defaults reset, push states: loading, unsupported, needs-install, not-set-up, denied, revoked, default, granted; enable/disable; failed deliveries), Appearance (light/dark switch, first-paint cache), Log out last.
- Auth: sign in, sign up (name, e-mail, password with leak-check note, age declaration), forgot, reset (token from the fragment, mismatch check), verify (working / done / failed / missing token), mode notices (accounts off, server unreachable, demo memory mode).
- Data-testids kept: `theme-toggle`, `reminders`, `push-state`, `in-app-reminders`, `weekly-review`, `reschedule`, `draft`, `save-status`, `export-status`, `account-summary`, `account-name|email|password`.

### States
Loading (skeleton rail), empty (no plans, no sessions today, empty plan list), error (storage failed, plans unreadable, save failed, account unreachable), success (toast with Undo after a mark, banners after replan/move), disabled/working buttons, field errors tied with `aria-describedby`.

## 2. Research (2026-11-28; web search and page fetches; summaries of reviews, vendor pages and help articles, not hands-on use)
1. **Things 3** (MacStories review, App Store text): start date feeds Today, deadline is separate; a "This Evening" band keeps one screen; calendar events above tasks, greyed when past; rescheduling is direct manipulation; "invisible" UI, white space, bold type. Transferable: Today is a short ordered list separating "when I work" from "when it is due"; past things recede; one primary action is always reachable.
2. **Sunsama** (help centre): estimate first, then place a work session at the time you will do it; session length equals the estimate; when a task moves day, unfinished sessions are removed and it must be placed again; finishing early shortens the block. Transferable: a block's height is its length; a plan is a promise about time; moving is explicit.
3. **Structured** (App Store text, user reports): the day as a visual timeline where tasks, events and routines sit in sequence; an inbox feeding it; drag to schedule. A user report of friction: snapping to a start time that cannot be adjusted. Transferable: the timeline is the home screen; free time must be visible; never hide how a time was chosen.
4. **Fantastical** (reviews): natural-language entry that updates the calendar as you type; a day strip above a continuous agenda; tap a day to go there. Transferable: the day ribbon; text first, form as the correction step (Orari already does this).
5. **Linear** (redesign notes 2024): hierarchy, balance and density were the goal; fewer icons, simpler headers, a theme system generating light and dark. Transferable: quiet chrome, at most one icon per control, tokens generate both modes.
6. **Notion Calendar / Cron** (product page, third-party analysis): a command menu (Ctrl/Cmd+K) carries the complexity so the UI stays sparse; keyboard-first. Transferable: a jump palette instead of more chrome; the keyboard is a first-class input.

Principles applied: (a) the day is spatial, not a list of rows; (b) free time is shown and named; (c) one thing at a time is "now"; (d) detail opens over the context (sheets), it does not push the page; (e) chrome is small and one navigation sits in the thumb zone on phones; (f) text first, form to correct; (g) every state change is acknowledged and reversible (toast with Undo).

## 3. Concept
**The rail.** A study day is a vertical rail of time. Each session is a block as tall as it is long, tinted by its subject, with a node on the rail (ring ahead, filled done, red ring missed, red fill now), the start time on the left and the end under it. Gaps of 20 minutes or more are named ("1 h 35 min free"). On today a red "now" line sits where the clock is and the block in progress carries a progress bar. The same block is used on Today, on the selected day of the Week on phones and tablets, and on the plan page.

Signature elements: the rail with its now line; the subject colour (each plan one of six hues, tinting its blocks, its plan panel and its strip); the **plan strip** (a plan as one bar of time, one tick per session: filled done, half partly, ringed missed, outlined ahead, a line for today); the **ink dock** (floating navigation); the **sheet** (session quick view and marks).

App shell (no sidebar):
- Phone (< 768): header with wordmark and search; floating pill dock at the bottom with Today, Week, New plan (the one coloured item), Plans, Settings, safe-area aware. Detail opens as a bottom sheet.
- Tablet and laptop (>= 768): the same `<nav aria-label="Main">` becomes a centred pill in the header; search shows its Ctrl K hint; sheets become a 460 px side panel. Today is two columns (brief and next session left, the rail right); Week is a true seven-column time grid from 1024 px, overlapping sessions side by side.
- Command palette (Ctrl/Cmd+K or `/`): screens, plans, sessions, theme.

Navigation model: five destinations in the dock; deeper levels use a back link at the top; overlays (sheets, palette, confirmations) are native `<dialog>` elements with focus trap, Esc and focus return.

### Tokens (source of truth `client/src/styles.css`; contrast enforced by `client/src/contrast.test.ts`, 118 checks)
- Colour, light "Daylight": page `#eef0f5`, surface `#fff`, sunk `#e3e6ee`, text `#0e1120`, muted `#4a5167`, primary (ink) `#0e1120`, control edge `#6a7189`, now `#bf3019`, focus `#3550d6`, ok/warn/bad with washes, six subject hues each with a wash. Dark "Midnight": page `#0a0c13`, surface `#151926`, text `#edeff7`, primary is light ink, now `#ff8a6b`, lighter hues on dark washes. Primary buttons are ink-filled; the red-orange "now" colour is reserved for the present moment and New plan.
- Type: system stack only (Segoe UI Variable / system-ui); headings weight 800, tracking -0.025em; tabular numerals for every time. Scale: eyebrow 12 caps, small 13-14, body 16, lead 18, h2 20-30, h1 34 (phone) / 48, time figure 48.
- Shape: controls 12 px, blocks 18 px, panels and sheets 28 px, chips and buttons fully round. Spacing: Tailwind 4 px scale, 16 px gutter (phone), 32 px (md+). Elevation: tonal surfaces (page, surface, sunk); shadow only on the dock, sheets, toasts, sticky action bars.
- Targets: 44 px minimum for every control, 46-52 for primary actions.
- Motion: sheet slide 240 ms, new blocks rise 220 ms, toast 200 ms, skeleton pulse; all disabled by `prefers-reduced-motion`. Native CSS only.
- Icons: 24 px outline set drawn in `ui/Icon.tsx` (no files). Session kind is a shape plus a word.

### Components
Buttons (primary ink pill, secondary tonal with edge, quiet underlined, danger tonal, icon), chips and segmented controls (`aria-pressed`/`aria-checked`, check icon plus colour), inputs (filled surface, 1.5 px control edge, 2 px red when invalid, label above, hint and error by `aria-describedby`), session block, rail, ribbon, week grid, plan strip, banner (icon + title + tint, never colour alone), tags, sheet, toast with Undo, skeleton rail, ghost-rail empty state, disclosure row, stepper, progress ring.

## 4. Where each route changed (new structure; same URLs and data)
Shell + nav (dock / centred bar, search palette) · Today (brief column + rail, now line, gaps, quick tick, sheet) · Week (day ribbon + selected-day rail on phone/tablet, time grid on laptop, review as a stacked bar) · New plan (stepper, composer with examples, form as sections with a day picker, sticky action bar) · Plans (colour plan panels with strips) · Plan (hero with strip, actions open sheets, days as date column + blocks) · Session (hero, numbered steps, sticky "How did it go?") · Settings (three disclosure rows with live summaries, theme previews) · Sign in/up/forgot/reset/verify (rail motif frame) · Not found / empty / error / loading states · reminders and replan notices (banners).

## 5. Critique passes
(Recorded in section 6 after each browser pass.)

## 6. Visual critique log (screenshots in `D:\Promotech\ibp-work\orari-v2\r1` to `r5` and `s1`, outside the repo)

**Pass 1 (r1, phone light, then desktop light) - weaknesses found, fixed:**
1. The session block class `.block` collided with Tailwind's `block` utility, giving every `display:block` element a grey rounded background (visible as a pill behind the Settings summaries). Renamed the session classes to `.sess-*`.
2. Component CSS was unlayered and silently beat Tailwind utilities (`md:w-auto` did nothing). Moved typography to `@layer base` and components to `@layer components`.
3. Dock label "New plan" wrapped to two lines on a phone: nowrap and tighter padding.
4. Today on a phone buried the rail under the next-session panel and the counters. Reordered with CSS `order` (heading and ring, nudges, rail, then counters); the next-session panel is hidden on a phone when the next session is already on today's rail.
5. New plan form: a floated legend left a large gap under each section title; legends are now plain. The day picker repeated "Not set" seven times; only Study and Rest are written out.
6. Session heading too large for long titles on a phone: 24 px up to sm.
7. Plan strips: ticks too thin and overlapping; made wider and added faint week dividers.

**Pass 2 (r3 all sizes, both modes, then r4/r5) - weaknesses found, fixed:**
1. At 768 px the header overflowed the page (scroll width 876 against 768): the Search label and Ctrl K hint now show from 1024 px; between 768 and 1023 only the icon shows. Re-shot, no overflow.
2. The search palette was a full-height empty sheet on a laptop (`height:auto` stretches a fixed dialog): now `fit-content`.
3. Overlapping sessions in the week grid drew on top of each other: now side by side in lanes.
4. Example chips on the description step were cut off with an ellipsis: they show the full text, one per row.
5. Banners were tall on a phone: tighter padding and gap.

**Remaining weaknesses (honest):** two stacked banners (reminders, replan) still push the rail down on a phone when both are present; the tablet width (768 to 1023) shows Today as a single column with free space on the right; the plan strip loses detail beyond roughly 40 sessions; the dock sits after the header in tab order although it is visually last on a phone; time inputs follow the browser's locale (12-hour in en-US); no automated visual-regression baseline exists; no screen-reader pass was done, only keyboard order and focus ring checks.
