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
import { CommandPalette } from "./ui/CommandPalette.tsx";
import { Icon } from "./ui/Icon.tsx";
import type { IconName } from "./ui/Icon.tsx";
import { SessionSheetProvider, ToastProvider } from "./ui/overlays.tsx";
import { buttonClass, Empty, Link, Notice, RailSkeleton } from "./ui/primitives.tsx";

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

function Wordmark() {
    return (
        <a href={hrefFor({ name: "today" })} onClick={handleLinkClick} className="flex items-center gap-2.5 rounded-full py-1 pr-2" aria-label="Orari, Today">
            <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8" fill="none">
                <rect width="32" height="32" rx="10" fill="var(--primary)" />
                <path d="M11 7v18" stroke="var(--on-primary)" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
                <rect x="15" y="7" width="10" height="8" rx="3" fill="var(--now)" />
                <rect x="15" y="18" width="7" height="7" rx="3" fill="var(--on-primary)" />
            </svg>
            <span className="font-display text-xl font-extrabold tracking-tight">Orari</span>
        </a>
    );
}

const NAV: { route: Exclude<Route, { name: "notFound" }>; label: string; icon: IconName; match: Route["name"][] }[] = [
    { route: { name: "today" }, label: "Today", icon: "today", match: ["today", "session"] },
    { route: { name: "week" }, label: "Week", icon: "week", match: ["week"] },
    { route: { name: "newPlan" }, label: "New plan", icon: "plus", match: ["newPlan"] },
    { route: { name: "plans" }, label: "Plans", icon: "plans", match: ["plans", "plan"] },
    { route: { name: "me" }, label: "Settings", icon: "me", match: ["me"] },
];

const TITLES: Record<Route["name"], string> = {
    today: "Today", week: "This week", newPlan: "New plan", plans: "Plans", plan: "Plan", session: "Session", me: "Settings",
    signIn: "Sign in", signUp: "Sign up", forgot: "Forgot password", reset: "New password", verify: "Confirm e-mail",
    notFound: "This page does not exist",
};

/** How wide each screen may be: the day and the week use the room, reading and forms stay in a column. */
const WIDTH: Partial<Record<Route["name"], string>> = { today: "max-w-5xl", week: "max-w-7xl", plans: "max-w-3xl", plan: "max-w-3xl", session: "max-w-2xl", newPlan: "max-w-2xl", me: "max-w-2xl" };

function Screen({ route }: { route: Route }) {
    const state = useStoreState();
    if (state.status === "loading") return <RailSkeleton />;
    if (state.status === "failed") return <Notice look="bad" role="alert" title={`Your plans could not be opened on this device: ${state.reason}`} />;
    return (
        <div className={`mx-auto flex w-full flex-col gap-6 ${WIDTH[route.name] ?? "max-w-4xl"}`}>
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
                    <Link to={{ name: "today" }} className={buttonClass("primary")}>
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
    const [palette, setPalette] = useState(false);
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

    // Ctrl+K (or Cmd+K) opens search anywhere; "/" opens it when no field has focus.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName));
            if ((e.key === "k" || e.key === "K") && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                setPalette(true);
            } else if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                setPalette(true);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    // Close search after any screen change.
    useEffect(() => setPalette(false), [route]);

    return (
        <div className="min-h-dvh">
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-on-primary">
                Skip to content
            </a>
            <header className="sticky top-0 z-20 bg-page">
                <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 md:grid md:grid-cols-[1fr_auto_1fr] md:px-8">
                <Wordmark />
                <nav aria-label="Main" className="dock">
                    {NAV.map(({ route: target, label, icon, match }) => (
                        <a key={target.name} href={hrefFor(target)} onClick={handleLinkClick} aria-current={match.includes(route.name) ? "page" : undefined} {...(target.name === "newPlan" ? { "data-new": "" } : {})}>
                            <Icon name={icon} size={22} />
                            {label}
                        </a>
                    ))}
                </nav>
                <div className="flex justify-end">
                    <button type="button" className="btn btn-icon lg:w-auto lg:gap-3 lg:px-4" aria-haspopup="dialog" aria-label="Search" onClick={() => setPalette(true)}>
                        <Icon name="search" size={20} />
                        <span className="hidden text-sm font-semibold lg:inline">Search</span>
                        <kbd className="hidden whitespace-nowrap rounded-md bg-surface px-1.5 py-0.5 text-xs font-bold text-muted lg:inline">Ctrl K</kbd>
                    </button>
                </div>
                </div>
            </header>

            <main id="main" ref={mainRef} tabIndex={-1} className="flex min-w-0 flex-col gap-6 px-4 pb-36 pt-3 outline-none md:px-8 md:pb-20">
                {booted.state === "starting" && <RailSkeleton />}
                {booted.state === "failed" && <Notice look="bad" role="alert" title={`Storage on this device could not be opened: ${booted.reason}`} />}
                {services && booted.state === "ready" && (
                    <ServicesContext.Provider value={services}>
                        <ToastProvider>
                            <SessionSheetProvider>
                                <ReminderSync />
                                <Screen route={route} />
                                <CommandPalette open={palette} onClose={() => setPalette(false)} />
                            </SessionSheetProvider>
                        </ToastProvider>
                    </ServicesContext.Provider>
                )}
            </main>
        </div>
    );
}
