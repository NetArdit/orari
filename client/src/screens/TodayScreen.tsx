import { useMemo } from "react";
import { createReplanFlow } from "../state/flows.ts";
import { durationMinutes } from "../domain/clock.ts";
import { InAppReminders } from "./Reminders.tsx";
import { currentPlan, needsReplan, nextSession, progressOf, streakDays, todayAgenda } from "../domain/progress.ts";
import { useClock, useFlow, useServices, useStoreState } from "../app/services.tsx";
import { AccountRecovery, Button, buttonClass, Empty, Link, Notice, ScreenTitle, SessionRow } from "../ui/primitives.tsx";
import { dayLabel, minutesLabel } from "../ui/text.ts";
import type { SessionStatus } from "../storage/model.ts";

export function TodayScreen() {
    const { api, store } = useServices();
    const state = useStoreState();
    const clock = useClock();
    const replan = useMemo(() => createReplanFlow({ api, store }), [api, store]);
    const replanState = useFlow(replan);

    if (state.status !== "ready") return null;
    const { plans, profile } = state;

    if (plans.length === 0) {
        return (
            <>
                <ScreenTitle eyebrow={dayLabel(clock.today)} title="Today" />
                <Empty title="No schedule yet">
                    <p className="text-muted">Create your first one in two minutes: say what you want to learn, until when, and when you are free.</p>
                    <Link to={{ name: "newPlan" }} className={buttonClass("primary", "self-start")}>
                        Create your first plan
                    </Link>
                </Empty>
            </>
        );
    }

    const agenda = todayAgenda(plans, clock);
    const next = nextSession(plans, clock);
    const allSessions = plans.filter((p) => p.state !== "draft").flatMap((p) => p.sessions);
    const progress = progressOf(allSessions, clock);
    const streak = streakDays(allSessions, clock);
    const live = plans.filter((p) => p.state !== "draft");
    const behind = live.find((p) => p.id === currentPlan(plans, clock)?.id && needsReplan(p, clock)) ?? live.find((p) => needsReplan(p, clock));
    const doneToday = agenda.filter((i) => i.state === "done" || i.state === "partial").length;

    const mark = (planId: string, sessionId: string) => (status: SessionStatus) => void store.markSession(planId, sessionId, status);

    return (
        <>
            <ScreenTitle eyebrow={dayLabel(clock.today)} title="Today">
                {agenda.length > 0 && (
                    <p className="text-muted">
                        {doneToday} of {agenda.length} sessions done{streak > 1 ? ` · ${streak} days in a row` : ""}
                    </p>
                )}
            </ScreenTitle>

            <InAppReminders />

            {state.saveError && (
                <Notice look="bad" role="alert" title="The change was not saved on this device">
                    <p className="text-sm">The mark was undone. Try again.</p>
                    <Button look="quiet" className="self-start" onClick={() => store.dismissSaveError()}>
                        OK
                    </Button>
                </Notice>
            )}

            {behind && replanState.status !== "done" && (
                <Notice look="warn" title={`You have missed sessions in "${behind.subject}"`}>
                    {replanState.status === "idle" && (
                        <>
                            <p className="text-sm">We can rearrange the rest of the plan so that it fits the time you have.</p>
                            <Button look="primary" className="self-start" onClick={() => replan.start({ planId: behind.id, profile: profile ?? { name: "Student", educationLevel: null } })}>
                                Rearrange the plan
                            </Button>
                        </>
                    )}
                    {replanState.status === "working" && (
                        <div role="status" className="flex flex-col gap-2">
                            <p className="text-sm">Rearranging the plan… this usually takes under a minute.</p>
                            <Button className="self-start" onClick={() => replan.cancel()}>
                                Stop
                            </Button>
                        </div>
                    )}
                    {replanState.status === "failed" && (
                        <div role="alert" className="flex flex-col gap-2">
                            <p className="text-sm">{replanState.failure.message}</p>
                            <AccountRecovery kind={replanState.failure.kind} />
                            <div className="flex flex-wrap gap-2">
                                <Button look="primary" onClick={() => { replan.reset(); replan.start({ planId: behind.id, profile: profile ?? { name: "Student", educationLevel: null } }); }}>
                                    Try again
                                </Button>
                                <Button look="quiet" onClick={() => replan.reset()}>
                                    Close
                                </Button>
                            </div>
                        </div>
                    )}
                </Notice>
            )}

            {replanState.status === "done" && (
                <Notice look="ok" role="status" title="The plan was rearranged">
                    <p className="text-sm">
                        {replanState.result.added} new sessions. What you have already done stays as it was.
                        {replanState.result.alreadyOver > 0 ? ` ${replanState.result.alreadyOver} of them are today, at hours that have already passed.` : ""}
                    </p>
                    <Button look="quiet" className="self-start" onClick={() => replan.reset()}>
                        OK
                    </Button>
                </Notice>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-10">
                <div className="flex flex-col gap-6 lg:col-start-2 lg:row-start-1">
                    {next ? (
                        <section aria-label="Next session" className="flex flex-col gap-3 rounded-m border border-line border-l-4 border-l-accent bg-raised p-5">
                            <p className="label">
                                Next session
                            </p>
                            <p className="flex flex-wrap items-baseline gap-x-3">
                                <span className="font-time text-4xl font-semibold leading-none tabular-nums text-accent">{next.session.startTime}</span>
                                <span className="text-sm text-muted">{next.state === "now" ? "in progress" : `until ${next.session.endTime} · ${minutesLabel(durationMinutes(next.session))}`}</span>
                            </p>
                            <p className="text-[13px] text-muted">
                                {next.subject}
                                {next.session.date !== clock.today ? ` · ${dayLabel(next.session.date)}` : ""}
                            </p>
                            <h2 className="text-xl leading-snug">{next.session.title}</h2>
                            {next.session.tasks.length > 0 && (
                                <ul className="ml-5 list-disc text-sm">
                                    {next.session.tasks.slice(0, 4).map((task) => (
                                        <li key={task}>{task}</li>
                                    ))}
                                </ul>
                            )}
                            <div className="flex flex-wrap gap-2 pt-1">
                                <Link to={{ name: "session", planId: next.planId, sessionId: next.session.id }} className={buttonClass("primary")}>
                                    Open the session
                                </Link>
                            </div>
                        </section>
                    ) : (
                        <Notice look="ok" title="No more sessions ahead">
                            <p className="text-sm">{progress.remaining === 0 ? "Everything planned is done or has passed." : "The next sessions are on the coming days."}</p>
                        </Notice>
                    )}

                    <dl className="grid grid-cols-3 divide-x divide-line rounded-m border border-line bg-raised text-center">
                        {[
                            ["Done", String(progress.done + progress.partial)],
                            ["Missed", String(progress.missed)],
                            ["Ahead", String(progress.remaining)],
                        ].map(([label, value]) => (
                            <div key={label} className="flex flex-col-reverse gap-0.5 px-2 py-3">
                                <dt className="label">{label}</dt>
                                <dd className="font-time text-2xl font-semibold tabular-nums">{value}</dd>
                            </div>
                        ))}
                    </dl>
                </div>

                <section aria-label="Today" className="flex flex-col gap-1 lg:col-start-1 lg:row-start-1">
                    <h2 className="label pb-1">Today</h2>
                    {agenda.length === 0 ? (
                        <p className="rounded-m border border-dashed border-control p-5 text-muted">You have no sessions planned today.</p>
                    ) : (
                        <ul className="rounded-m border border-line bg-raised px-4">
                            {agenda.map((item) => (
                                <SessionRow key={`${item.planId}:${item.session.id}`} item={item} onMark={mark(item.planId, item.session.id)} linkTo={{ name: "session", planId: item.planId, sessionId: item.session.id }} />
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </>
    );
}
