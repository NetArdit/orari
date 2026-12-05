import { useMemo, useState } from "react";
import { useServices } from "../app/services.tsx";
import { clockFrom } from "../domain/clock.ts";
import { mondayOf, reviewWeek, suggestionsFrom } from "../domain/review.ts";
import { applyProposal, proposalToShow, type ProposalMemory } from "../domain/schedule.ts";
import { readCapacity, writeCapacity } from "../domain/validate.ts";
import type { StoredPlan } from "../storage/model.ts";
import { Icon } from "../ui/Icon.tsx";
import { Button, Notice } from "../ui/primitives.tsx";
import { shortDate } from "../ui/text.ts";

const MEMORY_KEY = "orari.proposalMemory";
const loadMemory = (): ProposalMemory => {
    try {
        const v = JSON.parse(window.localStorage.getItem(MEMORY_KEY) ?? "null") as ProposalMemory | null;
        return v && typeof v.dismissedAt === "object" && v.dismissedAt ? v : { dismissedAt: {} };
    } catch {
        return { dismissedAt: {} };
    }
};
const saveMemory = (m: ProposalMemory) => {
    try {
        window.localStorage.setItem(MEMORY_KEY, JSON.stringify(m));
    } catch {
        /* the cooldown then holds for this visit only */
    }
};

/**
 * Missed sessions moved to new places: a proposal with a diff (what moves, from where to where, why), applied only when
 * the person confirms. Nothing is changed by looking at it. After "Not now" it stays away for a day.
 */
export function RescheduleProposal({ plan }: { plan: StoredPlan }) {
    const { store } = useServices();
    const [memory, setMemory] = useState(loadMemory);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);
    const capacity = readCapacity(window.localStorage);
    const proposal = useMemo(() => (plan.state === "draft" ? null : proposalToShow(plan, new Date(), capacity, memory)), [plan, memory, capacity.dailyMinutes, capacity.weeklyMinutes]);

    if (done) return <Notice look="ok" role="status" title="The sessions were moved. Nothing else changed." />;
    if (!proposal) return null;
    const apply = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        const next = applyProposal(plan, proposal, capacity);
        if (!next) setError("The plan changed since this was worked out, or the result would break a rule. Nothing was changed; a new proposal will be made.");
        else if (!(await store.savePlan(next))) setError("The change could not be saved on this device. Nothing was changed.");
        else setDone(true);
        setBusy(false);
    };
    const dismiss = () => {
        const next = { dismissedAt: { ...memory.dismissedAt, [plan.id]: Date.now() } };
        setMemory(next);
        saveMemory(next);
    };
    const fmt = (p: { date: string; startTime: string; endTime: string }) => `${shortDate(p.date)} ${p.startTime}–${p.endTime}`;
    return (
        <section aria-labelledby="proposal-title" className="banner" data-look="warn" data-testid="reschedule">
            <h2 id="proposal-title" className="banner-title text-lg">
                <Icon name="alert" size={20} />
                Move the missed sessions?
            </h2>
            <p className="text-sm">These sessions ended without being marked done or skipped. This is a proposal: nothing changes until you confirm.</p>
            {proposal.moves.length > 0 && (
                <ul className="flex flex-col gap-2 text-sm">
                    {proposal.moves.map((m) => (
                        <li key={m.sessionId} className="rounded-blk bg-surface p-3">
                            <span className="font-semibold">{m.title}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-2">
                                <s className="num text-muted">{fmt(m.from)}</s>
                                <Icon name="arrow" size={16} />
                                <span className="num font-semibold">{fmt(m.to)}</span>
                            </span>
                            <span className="block text-[13px] text-muted">{m.reason}</span>
                        </li>
                    ))}
                </ul>
            )}
            {proposal.unplaced.length > 0 && (
                <div className="text-sm" role="status">
                    <p className="font-semibold">Not placed:</p>
                    <ul className="ml-5 list-disc">
                        {proposal.unplaced.map((u) => (
                            <li key={u.sessionId}>
                                {u.title}: {u.reason} {u.fitsIfEndDate ? `It would fit if the end date moved to ${shortDate(u.fitsIfEndDate)}, or if you allowed more study time.` : "It does not fit even four weeks later with your limits; change the limits or the goal."}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {error && <p role="alert" className="text-sm font-semibold text-bad">{error}</p>}
            <div className="flex flex-wrap gap-2">
                {proposal.moves.length > 0 && (
                    <Button look="primary" disabled={busy} onClick={() => void apply()}>
                        {busy ? "Working…" : "Move them"}
                    </Button>
                )}
                <Button disabled={busy} onClick={dismiss}>
                    Not now
                </Button>
            </div>
        </section>
    );
}

/** The week at a glance, from what is recorded; suggestions are offered, never applied. */
export function WeeklyReview({ plans, weekStart }: { plans: readonly StoredPlan[]; weekStart?: string }) {
    const clock = clockFrom(new Date());
    const start = weekStart ?? mondayOf(clock.today);
    const review = reviewWeek(plans, start, new Date());
    const [dismissed, setDismissed] = useState<string[]>(() => {
        try {
            return JSON.parse(window.localStorage.getItem(`orari.dismissed.${start}`) ?? "[]") as string[];
        } catch {
            return [];
        }
    });
    const [capacity, setCapacity] = useState(() => readCapacity(window.localStorage));
    const [open, setOpen] = useState<string | null>(null);
    if (review.planned === 0) return null;
    const suggestions = suggestionsFrom(review).filter((s) => !dismissed.includes(s.id));
    const dismiss = (id: string) => {
        const next = [...dismissed, id];
        setDismissed(next);
        try {
            window.localStorage.setItem(`orari.dismissed.${start}`, JSON.stringify(next));
        } catch {
            /* this visit only */
        }
    };
    const hours = (m: number) => `${Math.floor(m / 60)} h ${m % 60} min`;
    // The week as one bar, each part with its own word below, never colour alone.
    const parts: [string, number, string][] = [
        ["Marked completed", review.completed, "var(--primary)"],
        ["Partly done", review.partial, "var(--h0)"],
        ["Skipped", review.skipped, "var(--control)"],
        ["Ended, not marked", review.unmarked, "var(--bad)"],
    ];
    return (
        <section aria-labelledby="review-title" className="panel-sunk flex flex-col gap-4" data-testid="weekly-review">
            <h2 id="review-title" className="text-2xl">This week, as recorded</h2>
            <div className="flex h-3 overflow-hidden rounded-sm bg-surface" aria-hidden="true">
                {parts.map(([label, n, color]) => (
                    <span key={label} style={{ width: `${(n / review.planned) * 100}%`, background: color }} />
                ))}
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-5">
                {[["Planned", review.planned] as [string, number], ...parts.map(([label, n]) => [label, n] as [string, number])].map(([label, value]) => (
                    <div key={label} className="flex flex-col-reverse">
                        <dt className="text-[13px] text-muted">{label}</dt>
                        <dd className="num text-2xl font-semibold leading-none">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="text-sm">
                Study time in sessions marked completed: <span className="font-semibold">{hours(review.confirmedMinutes)}</span>. Sessions that ended without a mark are not counted, because nothing says whether they happened. {review.upcoming} still to come.
            </p>
            {review.perPlan.length > 0 && (
                <ul className="text-sm">
                    {review.perPlan.map((p) => (
                        <li key={p.planId}>
                            {p.subject}: {p.completed} of {p.planned} marked completed
                        </li>
                    ))}
                </ul>
            )}
            {suggestions.map((s) => (
                <div key={s.id} className="flex flex-col gap-2 rounded-blk bg-surface p-4 text-sm" role="note">
                    <p className="text-[13px] text-muted">Based on: {s.evidence}.</p>
                    <p>{s.text}</p>
                    {open === s.id && s.action === "limits" && (
                        <label className="flex items-center gap-2">
                            Daily limit, hours
                            <input
                                type="number"
                                min={0.25}
                                step={0.25}
                                value={capacity.dailyMinutes / 60}
                                onChange={(e) => {
                                    const h = Number(e.target.value);
                                    if (!Number.isFinite(h) || h < 0.25) return;
                                    const next = { ...capacity, dailyMinutes: Math.round(h * 60) };
                                    setCapacity(next);
                                    writeCapacity(window.localStorage, next);
                                }}
                                className="input !w-24"
                            />
                        </label>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {s.action !== "none" && open !== s.id && <Button onClick={() => setOpen(s.id)}>{s.action === "reschedule" ? "Show me" : "Change the limit"}</Button>}
                        <Button look="quiet" onClick={() => dismiss(s.id)}>
                            Dismiss
                        </Button>
                    </div>
                    {open === s.id && s.action === "reschedule" && <p>Open the plan: a proposal with the exact moves is shown there, and nothing moves until you confirm.</p>}
                </div>
            ))}
        </section>
    );
}
