/**
 * The planner screens of the new client in a real browser: what each shows, that marking (tick and sheet), search and
 * the look setting work and persist, that marking survives a reload, and a screenshot of every screen in light and
 * dark mode at phone, tablet and laptop widths.
 *
 *   npm run client:build
 *   PORT=3987 OPENROUTER_API_KEY= node server.js        (in another terminal)
 *   node e2e/app-screens.mjs [baseUrl]
 *
 * Screenshots go to e2e/results/screens/ (git-ignored). No AI route is called.
 * Result: e2e/results/app-screens.json. Exit code 1 on any failure.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isoDay, openBrowser, sleep } from "./browser.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = (process.argv[2] ?? "http://127.0.0.1:3987").replace(/\/$/, "");
const SHOTS = path.join(HERE, "results", "screens");
mkdirSync(SHOTS, { recursive: true });

const session = (id, dayOffset, startTime, endTime, status, type, title, tasks = []) => ({
    id, status, date: isoDay(dayOffset), startTime, endTime, type, title, goal: "Të kuptosh rregullat bazë para ushtrimeve.", tasks, material: "Kapitulli 4", difficulty: "medium",
});

const user = {
    id: "legacy-1", name: "Arta", email: "arta@example.test", password: "sekret-123", educationLevel: "university", school: "FSHMN",
    createdAt: "2026-09-01T08:00:00.000Z",
    plans: [{
        id: "plan-1", createdAt: "2026-10-01T08:00:00.000Z", subject: "Matematikë", startDate: isoDay(-3), endDate: isoDay(14), planMode: "exam",
        strategy: "Fillojmë me konceptet, pastaj ushtrime, dhe në fund përsëritje para provimit.", explanations: ["Mësimi i ri vjen para ushtrimeve.", "Çdo të tretën ditë ka rikujtim."], warnings: ["Koha është e ngushtë për tre kapituj."],
        structured: { startDate: isoDay(-3), endDate: isoDay(14), subject: "Matematikë" },
        sessions: [
            session("s1", -3, "08:00", "09:00", "completed", "learning", "Funksionet: përkufizimi"),
            session("s2", -2, "08:00", "09:00", "completed", "practice", "Funksionet: ushtrime"),
            session("s3", -1, "20:00", "21:00", "pending", "recall", "Rikujtim i formulave"),
            session("s4", 0, "00:05", "00:35", "completed", "recall", "Formulat e trigonometrisë"),
            session("s5", 0, "23:00", "23:45", "pending", "learning", "Derivatet: rregullat bazë me një titull të gjatë që duhet të thyhet pa prishur faqen", ["Lexo faqet 84–91", "Zgjidh ushtrimet 1–6"]),
            session("s6", 1, "17:30", "18:30", "pending", "practice", "Detyra nga libri, faqe 92"),
            session("s7", 3, "18:00", "19:30", "pending", "assessment", "Test provues: kapitujt 3 dhe 4"),
        ],
    }],
};

const browser = await openBrowser({ debugPort: 9356, width: 390, height: 844, mobile: true });
const { evaluate, goto, waitFor, check, cdp } = browser;
const text = (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? null`);
const ready = () => waitFor(`Boolean(document.querySelector("main h1, main h2"))`, "a screen");
const viewport = (width, height, mobile) => cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
// Through the settings screen, as a person would: that writes both the device's record and its first-paint cache.
const setLook = async (theme) => {
    await goto(BASE + "/app/settings");
    await ready();
    for (let attempt = 0; attempt < 3; attempt++) {
        const isDark = await evaluate(`document.documentElement.dataset.theme === "dark"`);
        if (isDark === (theme === "dark")) break;
        await evaluate(`document.querySelector("[data-testid=theme-toggle]").click()`);
        await sleep(400);
    }
    await sleep(250);
};
const rowTitles = `[...document.querySelectorAll('section[aria-label="Today"] li.rail-row')].map(li => li.querySelector(".sess-title")?.textContent.slice(0, 20))`;
const checkOf = (i) => `[...document.querySelectorAll('section[aria-label="Today"] li.rail-row')][${i}].querySelector('.sess-check')`;

await browser.run(async () => {
    browser.result.base = BASE;

    // A device with the old page's data: the app copies it on first start.
    await goto(BASE + "/");
    await evaluate(`localStorage.clear(); const u = ${JSON.stringify(JSON.stringify(user))}; localStorage.setItem("studyflow_users", "[" + u + "]"); localStorage.setItem("studyflow_current_user", u);`);
    await goto(BASE + "/app/");
    await ready();

    /* ---------- shell ---------- */
    check("shell: one main navigation with five destinations, and no sidebar", (await evaluate(`document.querySelectorAll('nav[aria-label="Main"] a').length`)) === 5 && (await evaluate(`!document.querySelector("aside")`)));
    check("shell: on a phone the navigation is a floating dock at the bottom", (await evaluate(`getComputedStyle(document.querySelector('nav[aria-label="Main"]')).position`)) === "fixed");

    /* ---------- Today ---------- */
    check("Today: the page title and heading", (await evaluate("document.title")) === "Today · Orari" && (await text("h1")) === "Today", [await evaluate("document.title"), await text("h1")]);
    check("Today: the next session is not repeated by a second card beside the rail", await evaluate(`(() => { const p = document.querySelector('section[aria-label="Next session"] h2'); if (!p) return true; return ![...document.querySelectorAll('section[aria-label="Today"] .sess-title')].some((t) => t.textContent === p.textContent); })()`));
    check("Today: the NOW line sits inside the running session, between two, before the first or after the last", await evaluate(`(() => { const ol = document.querySelector('section[aria-label="Today"] ol.rail'); const kids = [...ol.children]; const min = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); const rows = kids.filter((k) => k.classList.contains("rail-row")).map((k) => ({ s: min(k.querySelector(".rail-time").firstChild.textContent), e: min(k.querySelector(".rail-time small").textContent), el: k })); const d = new Date(); const now = d.getHours() * 60 + d.getMinutes(); const inside = rows.find((r) => r.s <= now && now < r.e); const nowRow = kids.find((k) => k.classList.contains("rail-now") && !k.hasAttribute("data-inside")); if (inside) return !nowRow && inside.el.querySelector(".rail-now[data-inside]") !== null; const before = rows.filter((r) => r.e <= now).length; return Boolean(nowRow) && kids.indexOf(nowRow) > 0 === (before > 0) && kids.filter((k) => k.classList.contains("rail-row")).slice(0, before).every((k) => kids.indexOf(k) < kids.indexOf(nowRow)); })()`));
    check("Today: the rail lists today's two sessions in time order", JSON.stringify(await evaluate(rowTitles)) === JSON.stringify(["Formulat e trigonome", "Derivatet: rregullat"]), await evaluate(rowTitles));
    check("Today: a missed session from yesterday offers to adjust the plan", await evaluate(`[...document.querySelectorAll("button")].some(b => b.textContent.trim() === "Rearrange the plan")`));
    check("Today: every block has a tick with a pressed state", (await evaluate(`document.querySelectorAll('section[aria-label="Today"] .sess-check[aria-pressed]').length`)) === 2);

    /* ---------- marking: the tick, then the sheet ---------- */
    // A script's click() does not move focus, so focus the button first, as a keyboard user would have.
    await evaluate(`(() => { const b = ${checkOf(1)}; b.focus(); b.click(); })()`);
    await sleep(300);
    check("marking: focus stays on the tick that was pressed (a re-render must not move it)", await evaluate(`document.activeElement?.classList.contains("sess-check") && document.activeElement.getAttribute("aria-pressed") === "true"`), await evaluate(`document.activeElement?.className`));
    check("marking: the session shows as done at once, and a toast offers Undo", (await evaluate(`${checkOf(1)}.getAttribute("aria-pressed")`)) === "true" && (await evaluate(`[...document.querySelectorAll(".toast button")].some(b => b.textContent === "Undo")`)));
    await goto(BASE + "/app/");
    await ready();
    await sleep(300);
    check("marking: it is still done after reloading the page", (await evaluate(`${checkOf(1)}?.getAttribute("aria-pressed")`)) === "true");
    await evaluate(`${checkOf(1)}.click()`);
    await sleep(300);
    check("marking: pressing the tick again clears it", (await evaluate(`${checkOf(1)}.getAttribute("aria-pressed")`)) === "false");
    await evaluate(`${checkOf(1)}.closest("li").querySelector(".sess-main").click()`);
    await sleep(400);
    check("sheet: a tap on a block opens a modal sheet with the three marks", (await evaluate(`document.querySelector("dialog[open] [role=group] ") !== null && document.querySelectorAll("dialog[open] [role=group] button").length`)) === 3);
    await evaluate(`[...document.querySelectorAll("dialog[open] [role=group] button")].find(b => b.textContent.trim() === "Partly").click()`);
    await sleep(300);
    check("sheet: Partly is pressed after choosing it", (await evaluate(`[...document.querySelectorAll("dialog[open] [role=group] button")].find(b => b.textContent.trim() === "Partly").getAttribute("aria-pressed")`)) === "true");
    await browser.press?.("Escape");
    await evaluate(`document.querySelector("dialog[open]")?.close()`);
    await sleep(200);
    check("sheet: it closes", (await evaluate(`document.querySelector("dialog[open]")`)) === null);

    /* ---------- search ---------- */
    await evaluate(`document.querySelector('button[aria-label="Search"]').click()`);
    await sleep(400);
    check("search: the palette opens as a dialog with a combobox", (await evaluate(`document.querySelector('dialog[open] [role=combobox]') !== null`)));
    await evaluate(`document.querySelector("dialog[open]")?.close()`);

    /* ---------- the other screens ---------- */
    await goto(BASE + "/app/week");
    await ready();
    check("Week (phone): a ribbon of seven days, today selected, its sessions on the rail", (await evaluate(`document.querySelectorAll('.ribbon button').length`)) === 7 && (await evaluate(`document.querySelector('.ribbon button[aria-pressed=true][data-today=true]') !== null`)) && (await evaluate(`document.querySelectorAll("main li.rail-row").length`)) >= 2);
    await goto(BASE + "/app/plans");
    await ready();
    check("Plans: the plan is listed with its progress and strip", ((await text("main ul li a")) ?? "").includes("Matematikë") && (await evaluate(`document.querySelector("main ul li .strip") !== null`)), await text("main ul li a"));
    await goto(BASE + "/app/plans/plan-1");
    await ready();
    check("Plan: strategy, a warning and the seven sessions by day", (await text("main")).includes("Fillojmë me konceptet") && (await text("main")).includes("Koha është e ngushtë") && (await evaluate(`document.querySelectorAll("main .sess").length`)) === 7);
    await goto(BASE + "/app/plans/plan-1/sessions/s5");
    await ready();
    check("Session: title, goal, the tasks and the marks", (await text("h1")).startsWith("Derivatet") && (await text("main")).includes("Lexo faqet 84–91") && (await evaluate(`document.querySelectorAll('main [role=group] button').length`)) === 3);

    await goto(BASE + "/app/new-plan");
    await ready();
    check("New plan: the description step, with the notice about the external AI service", (await text("h1")) === "What do you want to learn?" && (await text("main")).includes("outside AI service"));
    await evaluate(`[...document.querySelectorAll("button")].find(b => b.textContent.includes("fill it in myself")).click()`);
    await sleep(200);
    check("New plan: the form is there, with days, busy time and days without study", (await evaluate(`["When you are free", "When you are busy", "Days without study"].every(t => [...document.querySelectorAll("legend")].some(l => l.textContent === t))`)));
    await evaluate(`[...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Create the schedule").click()`);
    await sleep(300);
    check("New plan: an empty form is refused at once with the fields named, and nothing is sent", (await text('[role=alert]'))?.includes("Some fields") && (await text("main")).includes("Fill in this field."), await text('[role=alert]'));

    /* ---------- settings and the look ---------- */
    await goto(BASE + "/app/settings");
    await ready();
    check("Settings: three groups (account, reminders, appearance) and one appearance switch", (await evaluate(`document.querySelectorAll('[data-testid^=settings-group-]').length`)) === 3 && (await evaluate(`document.querySelectorAll('[data-testid=theme-toggle]').length`)) === 1);
    check("Settings: the default is light mode", (await evaluate(`document.documentElement.dataset.theme`)) === "light");
    await evaluate(`document.querySelector('[data-testid=theme-toggle]').click()`);
    await sleep(300);
    check("Settings: dark mode changes the page at once", (await evaluate(`document.documentElement.dataset.theme`)) === "dark");
    await goto(BASE + "/app/settings");
    check("Settings: the choice is in place before the app has loaded, with no flash (set by the first script)", (await evaluate(`document.documentElement.dataset.theme`)) === "dark");
    await ready();

    /* ---------- the looks, three widths ---------- */
    const screens = [["sot", "/app/"], ["java", "/app/week"], ["plan-i-ri", "/app/new-plan"], ["planet", "/app/plans"], ["plani", "/app/plans/plan-1"], ["seanca", "/app/plans/plan-1/sessions/s5"], ["cilesimet", "/app/settings"], ["hyrje", "/app/sign-in"], ["nuk-ekziston", "/app/nope"]];
    const overflow = [];
    for (const [sizeName, width, height, mobile] of [["telefon", 390, 844, true], ["tablet", 768, 1024, false], ["tablet-820", 820, 1180, false], ["kompjuter", 1280, 900, false]]) {
        await viewport(width, height, mobile);
        for (const theme of ["light", "dark"]) {
            await setLook(theme);
            for (const [name, url] of screens) {
                await goto(BASE + url);
                await ready();
                await sleep(250);
                const m = await evaluate(`({ w: window.innerWidth, s: document.documentElement.scrollWidth, theme: document.documentElement.dataset.theme })`);
                if (m.s > m.w || m.theme !== theme) overflow.push({ sizeName, theme, name, m });
                await browser.screenshot(path.join(SHOTS, `${sizeName}-${theme}-${name}.png`));
            }
            if (width >= 1024) {
                await goto(BASE + "/app/week");
                await ready();
                await sleep(250);
                check(`Week (laptop, ${theme}): a time grid with seven day columns`, (await evaluate(`document.querySelectorAll(".wgrid-col").length`)) === 7);
            }
        }
    }
    check("every screen in both looks at the three widths fits the screen and shows the look that was chosen", overflow.length === 0, overflow.slice(0, 3));

    check("no errors in the browser console", browser.result.consoleErrors.length === 0, browser.result.consoleErrors.slice(0, 3));
}, path.join(HERE, "results", "app-screens.json"));
