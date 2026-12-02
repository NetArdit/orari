import { useMemo, useRef, useState } from "react";
import { byTime, durationMinutes } from "../domain/clock.ts";
import { icsFileName, planToIcs } from "../domain/ics.ts";
import { needsReplan, progressOf, sessionState } from "../domain/progress.ts";
import { createReplanFlow } from "../state/flows.ts";
import { navigate } from "../router/useRoute.ts";
import { useClock, useFlow, useServices, useStoreState } from "../app/services.tsx";
import { SessionBlock } from "../ui/DayRail.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useMark } from "../ui/overlays.tsx";
import { PlanStrip } from "../ui/PlanStrip.tsx";
import { Button, buttonClass, Empty, KindLabel, Link, Marks, Notice, Sheet, StatePill, TimeRange } from "../ui/primitives.tsx";
import { hueOf } from "../ui/subject.ts";
import { dayLabel, minutesLabel, shortDate, weekdayShort } from "../ui/text.ts";
import type { StoredPlan } from "../storage/model.ts";
import { RescheduleProposal } from "./Review.tsx";
import { signatureOf } from "../domain/schedule.ts";
import { capacityNeeded, publish, readCapacity, validatePlan, writeCapacity } from "../domain/validate.ts";

export function PlansScreen() {
    const state = useStoreState();
    const clock = useClock();
    if (state.status !== "ready") return null;

    return (
        <>
            <header className="flex flex-wrap items-end justify-between gap-4">
                <h1 className="text-[34px] sm:text-5xl">Plans</h1>
                <Link to={{ name: "newPlan" }} className={buttonClass("primary")}>
                    <Icon name="plus" size={18} />
                    New plan
                </Link>
            </header>
            {state.unreadable.length > 0 && (
                <Notice look="warn" title={state.unreadable.length === 1 ? "1 plan cannot be read" : `${state.unreadable.length} plans cannot be read`}>
                    <p className="text-sm">They are still on this device and have not been deleted.</p>
                </Notice>
            )}
            {state.plans.length === 0 ? (
                <Empty title="No plans yet">
                    <Link to={{ name: "newPlan" }} className={buttonClass("primary")}>
                        Create your first plan
                    </Link>
                </Empty>
            ) : (
                <ul className="flex flex-col gap-4">
                    {state.plans.map((plan) => {
                        const p = progressOf(plan.sessions, clock);
                        const ended = plan.endDate < clock.today;
                        return (
                            <li key={plan.id} data-h={hueOf(state.plans, plan.id)}>
                                <Link to={{ name: "plan", planId: plan.id }} className="flex flex-col gap-4 rounded-[28px] p-5 transition-transform hover:-translate-y-0.5 sm:p-6" style={{ background: "var(--sw)" }}>
                                    <span className="flex flex-wrap items-start justify-between gap-2">
                                        <span className="text-2xl font-extrabold leading-tight tracking-tight">{plan.subject}</span>
                                        {plan.state === "draft" ? <span className="tag" data-look="warn">Draft</span> : ended ? <span className="tag">Finished</span> : null}
                                    </span>
                                    <PlanStrip plan={plan} clock={clock} />
                                    <span className="text-[14px] text-muted">
                                        {shortDate(plan.startDate)} – {shortDate(plan.endDate)} · {ended ? "finished" : `${p.remaining} ahead`} · {p.done + p.partial}/{p.total} done
                                        {needsReplan(plan, clock) ? ` · ${p.missed} missed` : ""}
                                    </span>
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}

export function PlanScreen({ planId }: { planId: string }) {
    const { api, store } = useServices();
    const state = useStoreState();
    const clock = useClock();
    const replan = useMemo(() => createReplanFlow({ api, store }), [api, store]);
    const replanState = useFlow(replan);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [calendarOpen, setCalendarOpen] = useState(false);
    const [reminder, setReminder] = useState<number | null>(() => {
        try {
            const v = window.localStorage.getItem("orari.icsReminder");
            return v === null || v === "" ? null : Number(v);
        } catch {
            return null;
        }
    });
    const [exportStatus, setExportStatus] = useState<ExportRecord | "failed" | null>(() => readExport(planId));

    if (state.status !== "ready") return null;
    const plan = state.plans.find((p) => p.id === planId);
    if (!plan) {
        return (
            <Empty title="This plan is not on this device">
                <Link to={{ name: "plans" }} className={buttonClass("secondary")}>
                    Back to Plans
                </Link>
            </Empty>
        );
    }

    const progress = progressOf(plan.sessions, clock);
    const hue = hueOf(state.plans, plan.id);
    const profile = state.profile ?? { name: "Student", educationLevel: null };
    const byDate = new Map<string, typeof plan.sessions>();
    for (const s of [...plan.sessions].sort(byTime)) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
    const percent = Math.round(progress.completion * 100);

    const exportIcs = () => {
        let text: string;
        try {
            text = planToIcs(plan, { now: new Date(), reminderMinutes: reminder });
        } catch {
            return setExportStatus("failed");
        }
        const record = { at: new Date().toISOString(), signature: signatureOf(plan), reminder };
        writeExport(plan.id, record);
        setExportStatus(record);
        const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = icsFileName(plan.subject);
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <>
            <Link to={{ name: "plans" }} className={buttonClass("quiet", "self-start -ml-3")}>
                <Icon name="left" size={18} />
                Plans
            </Link>

            <section data-h={hue} className="flex flex-col gap-5 rounded-[28px] p-5 sm:p-7" style={{ background: "var(--sw)" }}>
                <header className="flex flex-col gap-1.5">
                    <p className="eyebrow">
                        {shortDate(plan.startDate)} – {shortDate(plan.endDate)}
                    </p>
                    <h1 className="text-4xl sm:text-5xl">{plan.subject}</h1>
                </header>
                <PlanStrip plan={plan} clock={clock} tall />
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <p className="text-muted">
                        {progress.done + progress.partial} of {progress.total} sessions done · {percent}%
                    </p>
                    <div role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-surface">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                    </div>
                </div>
            </section>

            <div className="flex flex-wrap items-center gap-2">
                {needsReplan(plan, clock) && replanState.status === "idle" && (
                    <Button look="primary" onClick={() => replan.start({ planId: plan.id, profile })}>
                        Rearrange the plan
                    </Button>
                )}
                {plan.state !== "draft" && (
                    <Button onClick={() => setCalendarOpen(true)}>
                        <Icon name="calendar" size={18} />
                        Calendar file
                    </Button>
                )}
                <Button look="danger" className="md:ml-auto" onClick={() => setConfirmDelete(true)}>
                    <Icon name="trash" size={18} />
                    Delete the plan
                </Button>
            </div>

            <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this plan?" kind="center">
                <p>“{plan.subject}” and its {plan.sessions.length} sessions will be removed from this device. This cannot be undone.</p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        look="danger"
                        onClick={() => {
                            void store.deletePlan(plan.id).then((ok) => {
                                if (ok) navigate({ name: "plans" });
                            });
                        }}
                    >
                        Yes, delete it
                    </Button>
                    <Button look="quiet" onClick={() => setConfirmDelete(false)}>
                        No
                    </Button>
                </div>
            </Sheet>

            <Sheet open={calendarOpen} onClose={() => setCalendarOpen(false)} title="Calendar file">
                <div className="flex flex-col gap-4">
                    <label className="flex flex-col gap-1.5 text-sm font-bold">
                        Calendar reminder
                        <select
                            value={reminder === null ? "" : String(reminder)}
                            onChange={(e) => {
                                const v = e.target.value === "" ? null : Number(e.target.value);
                                setReminder(v);
                                try {
                                    window.localStorage.setItem("orari.icsReminder", v === null ? "" : String(v));
                                } catch {
                                    /* kept for this visit only */
                                }
                            }}
                            className="input font-normal"
                        >
                            <option value="">No reminder</option>
                            <option value="0">At the start</option>
                            {[5, 10, 15, 30, 60, 1440].map((m) => (
                                <option key={m} value={m}>
                                    {m === 1440 ? "1 day before" : `${m} min before`}
                                </option>
                            ))}
                        </select>
                    </label>
                    <Button look="primary" className="self-start" onClick={exportIcs}>
                        <Icon name="download" size={18} />
                        Download calendar file (.ics)
                    </Button>
                    <div className="flex flex-col gap-1 text-[13px] text-muted" data-testid="export-status">
                        <p>
                            <span className="font-bold text-ink">Calendar file:</span>{" "}
                            {exportStatus === null && "not created yet."}
                            {exportStatus === "failed" && "the file could not be created. Try again."}
                            {exportStatus !== null && exportStatus !== "failed" && exportStatus.signature === signatureOf(plan) && `created on ${exportStatus.at.slice(0, 10)}. A file is only created here; Orari cannot tell whether you added it to your calendar.`}
                            {exportStatus !== null && exportStatus !== "failed" && exportStatus.signature !== signatureOf(plan) && "out of date: the plan changed after the last file. Download it again. Events keep their identity, so a calendar that supports updates replaces them; otherwise remove the old events yourself."}
                        </p>
                        <p>Calendar not connected: whether your other events clash with these sessions cannot be checked or confirmed. Compare them yourself.</p>
                        {reminder !== null && exportStatus !== null && exportStatus !== "failed" && exportStatus.reminder !== reminder && <p>The reminder choice changed after the last file was created; download it again to include it.</p>}
                        {reminder !== null && <p>The reminder is written into the file as a calendar alarm. Whether your calendar app shows it is up to that app; Orari cannot check. The file is only created here: nothing is added to your calendar until you open it.</p>}
                    </div>
                </div>
            </Sheet>

            {plan.state === "draft" && <DraftPanel plan={plan} />}
            {plan.state !== "draft" && <RescheduleProposal plan={plan} />}

            {replanState.status === "working" && (
                <Notice role="status" title="Rearranging the plan…">
                    <Button className="self-start" onClick={() => replan.cancel()}>
                        Stop
                    </Button>
                </Notice>
            )}
            {replanState.status === "failed" && (
                <Notice look="bad" role="alert" title={replanState.failure.message}>
                    <Button look="quiet" className="self-start" onClick={() => replan.reset()}>
                        Close
                    </Button>
                </Notice>
            )}
            {replanState.status === "done" && (
                <Notice look="ok" role="status" title="The plan was rearranged">
                    <Button look="quiet" className="self-start" onClick={() => replan.reset()}>
                        OK
                    </Button>
                </Notice>
            )}

            {plan.strategy && (
                <details className="fold panel" open>
                    <summary>
                        <h2 className="text-xl">How we built it</h2>
                        <Icon name="down" className="chev" />
                    </summary>
                    <div className="flex flex-col gap-2 pb-1">
                        <p className="text-[15px]">{plan.strategy}</p>
                        {plan.explanations.length > 0 && (
                            <ul className="ml-5 list-disc text-sm text-muted">
                                {plan.explanations.map((e) => (
                                    <li key={e}>{e}</li>
                                ))}
                            </ul>
                        )}
                    </div>
                </details>
            )}
            {plan.warnings.length > 0 && (
                <Notice look="warn" title="Please note">
                    <ul className="ml-5 list-disc text-sm">
                        {plan.warnings.map((w) => (
                            <li key={w}>{w}</li>
                        ))}
                    </ul>
                </Notice>
            )}

            <div className="flex flex-col gap-5">
                {[...byDate.entries()].map(([date, sessions]) => (
                    <section key={date} aria-label={dayLabel(date)} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[5rem_minmax(0,1fr)]">
                        <h2 className={`flex flex-col items-center pt-2 ${date === clock.today ? "text-now" : ""}`}>
                            <span className="eyebrow !text-inherit">{weekdayShort(date)}</span>
                            <span className="num text-3xl">{date.slice(8).replace(/^0/, "")}</span>
                            <span className="text-xs font-semibold text-muted">{shortDate(date).split(" ")[1]?.slice(0, 3)}</span>
                        </h2>
                        <div data-h={hue}>
                            {sessions.map((session) => (
                                <SessionBlock key={session.id} item={{ planId: plan.id, subject: plan.subject, session, state: sessionState(session, clock) }} hue={hue} withTime />
                            ))}
                        </div>
                    </section>
                ))}
            </div>
        </>
    );
}

export function SessionScreen({ planId, sessionId }: { planId: string; sessionId: string }) {
    const state = useStoreState();
    const clock = useClock();
    const mark = useMark();
    if (state.status !== "ready") return null;

    const plan = state.plans.find((p) => p.id === planId);
    const session = plan?.sessions.find((s) => s.id === sessionId);
    if (!plan || !session) {
        return (
            <Empty title="This session was not found">
                <Link to={{ name: "today" }} className={buttonClass("secondary")}>
                    Back to Today
                </Link>
            </Empty>
        );
    }
    const sessionState_ = sessionState(session, clock);
    const hue = hueOf(state.plans, plan.id);

    return (
        <>
            <Link to={{ name: "plan", planId: plan.id }} className={buttonClass("quiet", "self-start -ml-3")}>
                <Icon name="left" size={18} />
                {plan.subject}
            </Link>
            <header data-h={hue} className="flex flex-col gap-4 rounded-[28px] p-5 sm:p-7" style={{ background: "var(--sw)" }}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <KindLabel kind={session.type} />
                    <StatePill state={sessionState_} />
                </div>
                <h1 className="text-2xl sm:text-4xl">{session.title}</h1>
                <p className="flex flex-wrap items-baseline gap-x-3">
                    <TimeRange session={session} className="text-4xl font-extrabold tracking-tight" />
                    <span className="text-muted">
                        {dayLabel(session.date)} · {minutesLabel(durationMinutes(session))}
                    </span>
                </p>
            </header>

            {session.goal && (
                <section className="flex flex-col gap-1.5">
                    <h2 className="eyebrow">Goal</h2>
                    <p className="text-lg">{session.goal}</p>
                </section>
            )}
            {session.tasks.length > 0 && (
                <section className="flex flex-col gap-3">
                    <h2 className="eyebrow">What to do in this session</h2>
                    <ol className="flex flex-col gap-2">
                        {session.tasks.map((task, i) => (
                            <li key={task} className="flex items-start gap-3 rounded-2xl bg-surface px-4 py-3.5">
                                <span aria-hidden="true" className="num grid size-7 shrink-0 place-items-center rounded-full bg-sunk text-sm font-extrabold">
                                    {i + 1}
                                </span>
                                <span className="pt-0.5">{task}</span>
                            </li>
                        ))}
                    </ol>
                </section>
            )}
            {session.material && (
                <p className="text-sm text-muted">
                    Material: <span className="font-semibold text-ink">{session.material}</span>
                </p>
            )}

            <section className="panel sticky bottom-28 z-10 flex flex-col gap-3 shadow-[0_10px_30px_rgba(10,12,25,0.18)] md:bottom-4">
                <h2 className="text-xl">How did it go?</h2>
                <Marks status={session.status} onMark={(status) => mark(plan.id, session.id, status)} label={`How it went: ${session.title}`} />
            </section>
        </>
    );
}

/** An AI plan waiting to be published. It is on no schedule and in no calendar file until the person publishes it. */
function DraftPanel({ plan }: { plan: StoredPlan }) {
    const { store } = useServices();
    const [capacity, setCapacity] = useState(() => readCapacity(window.localStorage));
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [editStatus, setEditStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
    const { violations, warnings } = useMemo(() => validatePlan(plan, capacity), [plan, capacity]);
    const needed = capacityNeeded(plan);
    const onlyCapacity = violations.length > 0 && violations.every((v) => v.code === "DAILY_CAPACITY" || v.code === "WEEKLY_CAPACITY");

    const doPublish = async () => {
        if (busy) return;
        setBusy(true);
        setSaveError(null);
        const result = publish(plan, capacity, new Date());
        if (result.ok && result.plan !== plan && !(await store.savePlan(result.plan))) setSaveError("The plan could not be saved on this device. It is still a draft; try again.");
        setBusy(false);
    };
    const discard = async () => {
        if (busy) return;
        setBusy(true);
        await store.deletePlan(plan.id);
        navigate({ name: "newPlan" });
    };
    const setLimit = (key: "dailyMinutes" | "weeklyMinutes", hours: number) => {
        if (!Number.isFinite(hours) || hours < 0.25) return;
        const next = { ...capacity, [key]: Math.round(hours * 60) };
        setCapacity(next);
        writeCapacity(window.localStorage, next);
    };

    return (
        <section aria-label="Draft" className="flex flex-col gap-4 rounded-[28px] bg-warn-wash p-5 sm:p-6" data-testid="draft">
            <h2 className="flex items-center gap-2 text-2xl">
                <Icon name="edit" size={22} />
                Draft: review before it goes on your schedule
            </h2>
            <p className="text-sm">This plan was made by the AI. It is not on your Today or Week screens and not in any calendar file until you publish it. Nothing here expires.</p>
            {violations.length > 0 && (
                <div role="alert" className="flex flex-col gap-1 rounded-2xl bg-bad-wash p-4">
                    <p className="text-sm font-bold text-bad">This plan cannot be published as it is:</p>
                    <ul className="ml-5 list-disc text-sm">
                        {violations.slice(0, 8).map((v, i) => (
                            <li key={i}>{v.message}</li>
                        ))}
                        {violations.length > 8 && <li>…and {violations.length - 8} more.</li>}
                    </ul>
                </div>
            )}
            {warnings.length > 0 && (
                <div className="flex flex-col gap-1 rounded-2xl bg-surface p-4">
                    <p className="text-sm font-bold">Worth a look (does not block publishing):</p>
                    <ul className="ml-5 list-disc text-sm">
                        {warnings.slice(0, 5).map((v, i) => (
                            <li key={i}>{v.message}</li>
                        ))}
                    </ul>
                </div>
            )}
            <fieldset className="flex flex-wrap items-end gap-3 text-sm">
                <legend className="mb-2 font-bold">Study limits (suggested defaults: 2 h a day, 10 h a week)</legend>
                <label className="flex flex-col gap-1">
                    Per day, hours
                    <input type="number" min={0.25} step={0.25} value={capacity.dailyMinutes / 60} onChange={(e) => setLimit("dailyMinutes", Number(e.target.value))} className="input !w-28" />
                </label>
                <label className="flex flex-col gap-1">
                    Per week, hours
                    <input type="number" min={0.25} step={0.5} value={capacity.weeklyMinutes / 60} onChange={(e) => setLimit("weeklyMinutes", Number(e.target.value))} className="input !w-28" />
                </label>
            </fieldset>
            {onlyCapacity && (
                <p className="text-sm">
                    This plan fits if you allow up to {Math.ceil((needed.dailyMinutes / 60) * 4) / 4} h a day and {Math.ceil((needed.weeklyMinutes / 60) * 2) / 2} h a week, or if you create it again with a later end date.
                </p>
            )}
            <details className="fold rounded-2xl bg-surface px-4 text-sm">
                <summary className="font-bold">
                    Edit a session ({plan.sessions.length})
                    <Icon name="down" className="chev" />
                </summary>
                <ul className="flex flex-col gap-4 pb-4">
                    {plan.sessions.map((session) => (
                        <SessionEdit key={session.id} plan={plan} session={session} onStatus={setEditStatus} />
                    ))}
                </ul>
            </details>
            <p role="status" className="text-[13px] text-muted" data-testid="save-status">
                {editStatus === "saving" ? "Saving…" : editStatus === "saved" ? "All changes saved on this device." : editStatus === "error" ? "The last change was not saved. Try again." : "Your changes are saved on this device as you make them."}
            </p>
            {saveError && <p role="alert" className="text-sm font-bold text-bad">{saveError}</p>}
            <div className="flex flex-wrap gap-2">
                <Button look="primary" disabled={busy || violations.length > 0} onClick={() => void doPublish()}>
                    {busy ? "Working…" : "Publish plan"}
                </Button>
                <Link to={{ name: "newPlan" }} className={buttonClass("secondary")}>
                    Create it again
                </Link>
                <Button look="danger" disabled={busy} onClick={() => void discard()}>
                    Reject and delete
                </Button>
            </div>
        </section>
    );
}

interface ExportRecord {
    at: string;
    signature: string;
    reminder: number | null;
}
const EXPORTS_KEY = "orari.exports";
function readExport(planId: string): ExportRecord | null {
    try {
        const all = JSON.parse(window.localStorage.getItem(EXPORTS_KEY) ?? "{}") as Record<string, ExportRecord>;
        const r = all[planId];
        return r && typeof r.at === "string" && typeof r.signature === "string" ? r : null;
    } catch {
        return null;
    }
}
function writeExport(planId: string, record: ExportRecord) {
    try {
        const all = JSON.parse(window.localStorage.getItem(EXPORTS_KEY) ?? "{}") as Record<string, ExportRecord>;
        all[planId] = record;
        window.localStorage.setItem(EXPORTS_KEY, JSON.stringify(all));
    } catch {
        /* the status then shows "not created" after a reload, which is the safe side */
    }
}

/** One session of a draft: date, times and title, saved on this device a moment after the last keystroke. */
function SessionEdit({ plan, session, onStatus }: { plan: StoredPlan; session: StoredPlan["sessions"][number]; onStatus: (s: "idle" | "saving" | "saved" | "error") => void }) {
    const { store } = useServices();
    const [draft, setDraft] = useState({ title: session.title, date: session.date, startTime: session.startTime, endTime: session.endTime });
    const timer = useRef<number | undefined>(undefined);
    const change = (patch: Partial<typeof draft>) => {
        const next = { ...draft, ...patch };
        setDraft(next);
        onStatus("saving");
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(async () => {
            const valid = next.title.trim() !== "" && /^\d{4}-\d{2}-\d{2}$/.test(next.date) && /^([01]\d|2[0-3]):[0-5]\d$/.test(next.startTime) && /^([01]\d|2[0-3]):[0-5]\d$/.test(next.endTime);
            if (!valid) return onStatus("idle");
            const edited = { ...plan, sessions: plan.sessions.map((x) => (x.id === session.id ? { ...x, ...next, title: next.title.trim() } : x)).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime)) };
            onStatus((await store.savePlan(edited)) ? "saved" : "error");
        }, 700);
    };
    return (
        <li className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <label className="flex flex-col gap-1 text-[13px] font-bold">
                Title
                <input value={draft.title} maxLength={200} onChange={(e) => change({ title: e.target.value })} className="input font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-bold">
                Date
                <input type="date" value={draft.date} onChange={(e) => change({ date: e.target.value })} className="input font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-bold">
                From
                <input type="time" value={draft.startTime} onChange={(e) => change({ startTime: e.target.value })} className="input font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-[13px] font-bold">
                Until
                <input type="time" value={draft.endTime} onChange={(e) => change({ endTime: e.target.value })} className="input font-normal" />
            </label>
        </li>
    );
}
