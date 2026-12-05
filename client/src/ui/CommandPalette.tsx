import { useEffect, useMemo, useRef, useState } from "react";
import { useServices, useStoreState } from "../app/services.tsx";
import { LOOKS } from "../settings/appearance.ts";
import { navigate } from "../router/useRoute.ts";
import type { Route } from "../router/routes.ts";
import { Icon } from "./Icon.tsx";
import type { IconName } from "./Icon.tsx";
import { Sheet } from "./primitives.tsx";
import { shortDate } from "./text.ts";

interface Command {
    id: string;
    label: string;
    hint: string;
    icon: IconName;
    run: () => void;
}

/** Jump to any screen, plan or session by typing; Up and Down choose, Enter goes, Esc closes. Opens with Ctrl+K, or / outside a field. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { appearance, setAppearance } = useServices();
    const state = useStoreState();
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const input = useRef<HTMLInputElement>(null);
    const dark = appearance.colorMode === "dark";

    useEffect(() => {
        if (open) {
            setQuery("");
            setActive(0);
            window.setTimeout(() => input.current?.focus(), 30);
        }
    }, [open]);

    const commands = useMemo<Command[]>(() => {
        const go = (route: Exclude<Route, { name: "notFound" }>) => () => navigate(route);
        const list: Command[] = [
            { id: "today", label: "Today", hint: "Screen", icon: "today", run: go({ name: "today" }) },
            { id: "week", label: "This week", hint: "Screen", icon: "week", run: go({ name: "week" }) },
            { id: "new", label: "New plan", hint: "Screen", icon: "plus", run: go({ name: "newPlan" }) },
            { id: "plans", label: "Plans", hint: "Screen", icon: "plans", run: go({ name: "plans" }) },
            { id: "settings", label: "Settings", hint: "Screen", icon: "me", run: go({ name: "me" }) },
            { id: "theme", label: dark ? "Switch to light mode" : "Switch to dark mode", hint: "Appearance", icon: dark ? "sun" : "moon", run: () => setAppearance(dark ? LOOKS.light : LOOKS.dark) },
        ];
        if (state.status === "ready") {
            for (const plan of state.plans) {
                list.push({ id: `plan-${plan.id}`, label: plan.subject, hint: "Plan", icon: "plans", run: go({ name: "plan", planId: plan.id }) });
                if (plan.state === "draft") continue;
                for (const s of plan.sessions) list.push({ id: `s-${plan.id}-${s.id}`, label: s.title, hint: `${plan.subject} · ${shortDate(s.date)}`, icon: "today", run: go({ name: "session", planId: plan.id, sessionId: s.id }) });
            }
        }
        return list;
    }, [state, dark, setAppearance]);

    const q = query.trim().toLowerCase();
    const shown = useMemo(() => {
        const base = q === "" ? commands.filter((c) => !c.id.startsWith("s-")) : commands.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q));
        return base.slice(0, 8);
    }, [commands, q]);

    const run = (c: Command | undefined) => {
        if (!c) return;
        onClose();
        c.run();
    };

    return (
        <Sheet open={open} onClose={onClose} title="Search" kind="center">
            <div className="flex flex-col gap-3">
                <input
                    ref={input}
                    type="text"
                    role="combobox"
                    aria-expanded="true"
                    aria-controls="palette-list"
                    aria-activedescendant={shown[active] ? `palette-${shown[active]!.id}` : undefined}
                    aria-label="Search screens, plans and sessions"
                    placeholder="Go to a screen, plan or session"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "ArrowDown") {
                            e.preventDefault();
                            setActive((a) => Math.min(shown.length - 1, a + 1));
                        } else if (e.key === "ArrowUp") {
                            e.preventDefault();
                            setActive((a) => Math.max(0, a - 1));
                        } else if (e.key === "Enter") {
                            e.preventDefault();
                            run(shown[active]);
                        }
                    }}
                    className="input"
                />
                <ul id="palette-list" role="listbox" aria-label="Results" className="flex flex-col gap-1">
                    {shown.length === 0 && <li className="px-2 py-3 text-muted">Nothing matches “{query}”.</li>}
                    {shown.map((c, i) => (
                        <li key={c.id} id={`palette-${c.id}`} role="option" aria-selected={i === active} onMouseMove={() => setActive(i)} onClick={() => run(c)} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-blk px-3 ${i === active ? "bg-sunk" : ""}`}>
                            <Icon name={c.icon} size={20} />
                            <span className="min-w-0 flex-1 font-semibold">{c.label}</span>
                            <span className="shrink-0 text-[13px] text-muted">{c.hint}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </Sheet>
    );
}
