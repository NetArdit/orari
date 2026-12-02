import type { ReactNode } from "react";
import { useServices } from "../app/services.tsx";
import { LOOKS } from "../settings/appearance.ts";
import { loadPrefs } from "../state/reminderStore.ts";
import { Icon } from "../ui/Icon.tsx";
import type { IconName } from "../ui/Icon.tsx";
import { ScreenTitle } from "../ui/primitives.tsx";
import { AccountPanel, LogOutButton, useAccountState } from "./AccountScreens.tsx";
import { RemindersPanel } from "./Reminders.tsx";

/** One group of settings: a row with a headline and, when closed, a line saying how it is set now. */
function Group({ id, icon, title, summary, open, children }: { id: string; icon: IconName; title: string; summary: string; open?: boolean; children: ReactNode }) {
    return (
        <details id={`settings-${id}`} className="fold panel" open={open} data-testid={`settings-group-${id}`}>
            <summary>
                <span className="flex min-w-0 items-center gap-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sunk">
                        <Icon name={icon} />
                    </span>
                    <span className="min-w-0">
                        <h2 className="text-xl">{title}</h2>
                        <span className="block truncate text-sm font-normal text-muted">{summary}</span>
                    </span>
                </span>
                <Icon name="down" className="chev text-muted" />
            </summary>
            <div className="flex flex-col gap-3 pb-1 pt-3">{children}</div>
        </details>
    );
}

const leadText = (m: number | null) => (m === null ? "No reminder" : m === 0 ? "At the start" : m === 1440 ? "1 day before" : `${m} min before`);

/** Three groups instead of one long page: the account, the reminders, the look. Log out stays last. */
export function SettingsScreen() {
    const { appearance, setAppearance } = useServices();
    const account = useAccountState();
    const dark = appearance.colorMode === "dark";
    const accountSummary = account.status === "signedIn" ? `${account.user.name} · ${account.user.email}` : account.status === "signedOut" ? "Not signed in" : "Sign-in is not available";

    return (
        <>
            <ScreenTitle title="Settings" />

            <Group id="account" icon="me" title="Account" summary={accountSummary} open>
                <AccountPanel />
            </Group>
            <Group id="reminders" icon="bell" title="Reminders" summary={leadText(loadPrefs().leadMinutes)}>
                <RemindersPanel />
            </Group>
            <Group id="appearance" icon={dark ? "moon" : "sun"} title="Appearance" summary={dark ? "Dark mode" : "Light mode"}>
                <section aria-label="Appearance" className="flex flex-col gap-4">
                    <p className="text-sm text-muted">Choose light or dark. The choice is kept on this device.</p>
                    <div className="grid grid-cols-2 gap-3" aria-hidden="true">
                        {(["light", "dark"] as const).map((mode) => (
                            <div key={mode} data-theme={mode} className={`flex flex-col gap-2 rounded-2xl p-3 ${(mode === "dark") === dark ? "ring-[3px] ring-focus" : ""}`} style={{ background: "var(--page)", color: "var(--text)" }}>
                                <span className="text-xs font-extrabold">{mode === "dark" ? "Midnight" : "Daylight"}</span>
                                <span className="block h-9 rounded-xl" data-h="0" style={{ background: "var(--sw)", boxShadow: "inset 5px 0 0 var(--sh)" }} />
                                <span className="block h-6 w-2/3 rounded-xl" data-h="2" style={{ background: "var(--sw)", boxShadow: "inset 5px 0 0 var(--sh)" }} />
                                <span className="block h-1 w-full rounded" style={{ background: "var(--now)" }} />
                            </div>
                        ))}
                    </div>
                    <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" data-testid="theme-toggle" onClick={() => setAppearance(dark ? LOOKS.light : LOOKS.dark)} className="btn btn-secondary self-start">
                        <Icon name={dark ? "moon" : "sun"} size={20} />
                        <span>{dark ? "Dark mode" : "Light mode"}</span>
                        <span aria-hidden="true" className={`ml-2 flex h-6 w-11 items-center rounded-full p-0.5 ${dark ? "bg-primary" : "bg-control"}`}>
                            <span className={`block size-5 rounded-full bg-surface transition-transform ${dark ? "translate-x-5" : ""}`} />
                        </span>
                    </button>
                </section>
            </Group>

            <LogOutButton />
        </>
    );
}
