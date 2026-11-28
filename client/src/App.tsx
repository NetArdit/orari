import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createApiClient } from "./api/client.ts";
import { ServicesContext, useStoreState } from "./app/services.tsx";
import type { Services } from "./app/services.tsx";
import { hrefFor } from "./router/routes.ts";
import type { Route } from "./router/routes.ts";
import { handleLinkClick, useRoute } from "./router/useRoute.ts";
import { ForgotScreen, ResetScreen, SignInScreen, SignUpScreen, VerifyScreen } from "./screens/AccountScreens.tsx";
import { NewPlanScreen } from "./screens/NewPlanScreen.tsx";
import { PlanScreen, PlansScreen, SessionScreen } from "./screens/PlansScreens.tsx";
import { SettingsScreen } from "./screens/SettingsScreen.tsx";
import { TodayScreen } from "./screens/TodayScreen.tsx";
import { ReminderSync } from "./screens/Reminders.tsx";
import { WeekScreen } from "./screens/WeekScreen.tsx";
import { applyAppearance, parseAppearance, readCachedAppearance, writeCachedAppearance } from "./settings/appearance.ts";
import type { Appearance } from "./settings/appearance.ts";
import { createAccountStore } from "./state/accountStore.ts";
import { createPlanStore } from "./state/planStore.ts";
import { openIndexedDbStore } from "./storage/idb.ts";
import { migrateFromLegacy } from "./storage/legacy.ts";
import { createRepository } from "./storage/repository.ts";
import { buttonClass, Empty, Link } from "./ui/primitives.tsx";

const api = createApiClient();

type Boot = { state: "starting" } | { state: "failed"; reason: string } | { state: "ready"; services: Omit<Services, "appearance" | "setAppearance">; appearance: Appearance };

async function boot(): Promise<Boot> {
    const repository = createRepository(await openIndexedDbStore());
    // Plans kept by the earlier single-page version on this device are brought across once, quietly.
    await migrateFromLegacy(repository, window.localStorage);
    const store = createPlanStore(repository);
    await store.load();
    // Who is signed in is asked of the server in the background: the planner does not wait for it.
    const account = createAccountStore(api);
    void account.load();
    const stored = await repository.getAppearance();
    return {
        state: "ready",
        services: { api, repository, store, account },
        // The device's cached look is what the page is already showing; storage is the record behind it.
        appearance: stored ?? readCachedAppearance(window.localStorage),
    };
}

const ICON_PATHS: Record<string, string> = {
    today: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4M8 14l2.5 2.5L16 12",
    week: "M4 5h16v15H4zM4 10h16M9 10v10M14.5 10v10",
    newPlan: "M12 5v14M5 12h14",
    plans: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
    me: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
};

function NavIcon({ name }: { name: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[22px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d={ICON_PATHS[name]} />
        </svg>
    );
}

function Wordmark() {
    return (
        <span className="flex items-center gap-2.5">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-7 text-accent" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <rect x="2.5" y="2.5" width="19" height="19" rx="4" />
                <path d="M12 7v5l3.5 2" />
            </svg>
            <span className="font-display text-xl font-bold tracking-tight">Orari</span>
        </span>
    );
}

const NAV: { route: Exclude<Route, { name: "notFound" }>; label: string; match: Route["name"][] }[] = [
    { route: { name: "today" }, label: "Today", match: ["today", "session"] },
    { route: { name: "week" }, label: "Week", match: ["week"] },
    { route: { name: "newPlan" }, label: "New plan", match: ["newPlan"] },
    { route: { name: "plans" }, label: "Plans", match: ["plans", "plan"] },
    { route: { name: "me" }, label: "Settings", match: ["me"] },
];

const TITLES: Record<Route["name"], string> = {
    today: "Today", week: "This week", newPlan: "New plan", plans: "Plans", plan: "Plan", session: "Session", me: "Settings",
    signIn: "Sign in", signUp: "Sign up", forgot: "Forgot password", reset: "New password", verify: "Confirm e-mail",
    notFound: "This page does not exist",
};

function Screen({ route }: { route: Route }) {
    const state = useStoreState();
    if (state.status === "loading") return <p role="status" className="py-8 text-muted">Loading…</p>;
    if (state.status === "failed") return <p role="alert" className="py-8 font-semibold text-bad">Your plans could not be opened on this device: {state.reason}</p>;

    // Reading screens stay in a comfortable column; the week uses the whole width.
    const wide = route.name === "today" || route.name === "week";
    return (
        <div className={`flex w-full flex-col gap-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>
            <ScreenFor route={route} />
        </div>
    );
}

function ScreenFor({ route }: { route: Route }) {
    switch (route.name) {
        case "today":
            return <TodayScreen />;
        case "week":
            return <WeekScreen />;
        case "newPlan":
            return <NewPlanScreen />;
        case "plans":
            return <PlansScreen />;
        case "plan":
            return <PlanScreen planId={route.planId} />;
        case "session":
            return <SessionScreen planId={route.planId} sessionId={route.sessionId} />;
        case "me":
            return <SettingsScreen />;
        case "signIn":
            return <SignInScreen />;
        case "signUp":
            return <SignUpScreen />;
        case "forgot":
            return <ForgotScreen />;
        case "reset":
            return <ResetScreen />;
        case "verify":
            return <VerifyScreen />;
        case "notFound":
            return (
                <Empty title="This page does not exist">
                    <p className="text-muted">
                        The address <code>{route.path}</code> does not lead anywhere.
                    </p>
                    <Link to={{ name: "today" }} className={buttonClass("secondary", "self-start")}>
                        Back to Today
                    </Link>
                </Empty>
            );
    }
}

export function App() {
    const route = useRoute();
    const [booted, setBooted] = useState<Boot>({ state: "starting" });
    const [appearance, setAppearanceState] = useState<Appearance>(() => readCachedAppearance(window.localStorage));
    const mainRef = useRef<HTMLElement>(null);
    const first = useRef(true);

    useEffect(() => {
        let cancelled = false;
        boot()
            .then((result) => {
                if (cancelled) return;
                setBooted(result);
                if (result.state === "ready") setAppearanceState(result.appearance);
            })
            .catch((error: unknown) => {
                if (!cancelled) setBooted({ state: "failed", reason: error instanceof Error ? error.message : String(error) });
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // The look follows the setting: light mode or dark mode.
    useEffect(() => {
        applyAppearance(document.documentElement as unknown as { dataset: Record<string, string | undefined> }, appearance, false);
    }, [appearance]);

    const setAppearance = useCallback(
        (next: Appearance) => {
            const clean = parseAppearance(next);
            setAppearanceState(clean);
            writeCachedAppearance(window.localStorage, clean);
            if (booted.state === "ready") void booted.services.repository.saveAppearance(clean).catch(() => undefined);
        },
        [booted]
    );

    const services = useMemo<Services | null>(() => (booted.state === "ready" ? { ...booted.services, appearance, setAppearance } : null), [booted, appearance, setAppearance]);

    useEffect(() => {
        document.title = `${TITLES[route.name]} · Orari`;
        // After a screen change, move focus to the page so keyboard and screen-reader users start at the top of it.
        if (first.current) {
            first.current = false;
            return;
        }
        mainRef.current?.focus();
    }, [route]);

    return (
        <div className="min-h-dvh pb-20 md:grid md:grid-cols-[13.5rem_minmax(0,1fr)] md:pb-0 lg:grid-cols-[16rem_minmax(0,1fr)]">
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-30 focus:rounded-m focus:bg-raised focus:p-3">
                Skip to content
            </a>
            <header className="sticky top-0 z-10 flex h-14 items-center border-b border-line bg-surface px-4 md:hidden">
                <Wordmark />
            </header>

            <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:sticky md:inset-auto md:top-0 md:flex md:h-dvh md:flex-col md:gap-1 md:border-r md:border-t-0 md:px-3 md:py-5">
                <div className="mb-6 hidden px-3 md:block">
                    <Wordmark />
                </div>
                {NAV.map(({ route: target, label, match }) => {
                    const current = match.includes(route.name);
                    return (
                        <a
                            key={target.name}
                            href={hrefFor(target)}
                            onClick={handleLinkClick}
                            aria-current={current ? "page" : undefined}
                            className="relative flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold text-muted hover:text-ink aria-[current=page]:text-accent md:min-h-11 md:flex-row md:justify-start md:gap-3 md:rounded-m md:px-3 md:text-[15px] md:hover:bg-sunk md:aria-[current=page]:bg-accent-wash"
                        >
                            <span aria-hidden="true" className="absolute inset-x-5 top-0 h-[3px] rounded-b-sm md:hidden" style={current ? { background: "var(--accent)" } : undefined} />
                            <NavIcon name={target.name} />
                            {label}
                        </a>
                    );
                })}
            </nav>

            <main id="main" ref={mainRef} tabIndex={-1} className="flex min-w-0 flex-col gap-6 px-4 py-6 outline-none md:px-8 md:py-8 lg:px-12">
                {booted.state === "starting" && <p role="status" className="py-8 text-muted">Loading…</p>}
                {booted.state === "failed" && (
                    <p role="alert" className="py-8 font-semibold text-bad">
                        Storage on this device could not be opened: {booted.reason}
                    </p>
                )}
                {services && booted.state === "ready" && (
                    <ServicesContext.Provider value={services}>
                        <ReminderSync />
                        <Screen route={route} />
                    </ServicesContext.Provider>
                )}
            </main>
        </div>
    );
}
