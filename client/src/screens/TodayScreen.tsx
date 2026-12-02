import { useMemo } from "react";
import { createReplanFlow } from "../state/flows.ts";
import { durationMinutes } from "../domain/clock.ts";
import { InAppReminders } from "./Reminders.tsx";
import { currentPlan, needsReplan, nextSession, progressOf, streakDays, todayAgenda } from "../domain/progress.ts";
import { useClock, useFlow, useServices, useStoreState } from "../app/services.tsx";
import { DayRail } from "../ui/DayRail.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useSessionSheet } from "../ui/overlays.tsx";
import { AccountRecovery, Button, buttonClass, Empty, GhostRail, Link, Notice, ScreenTitle } from "../ui/primitives.tsx";
import { hueOf } from "../ui/subject.ts";
import { dayLabel, minutesLabel } from "../ui/text.ts";

export function TodayScreen() {
    const { api, store } = useServices();
    const state = useStoreState();
    const clock = useClock();
    const sheet = useSessionSheet();
    const replan = useMemo(() => createReplanFlow({ api, store }), [api, store]);
    const replanState = useFlow(replan);

    if (state.status !== "ready") return null;
    const { plans, profile } = state;

    if (plans.length === 0) {
        return (
            <>
                <ScreenTitle eyebrow={dayLabel(clock.today)} title="Today" />
                <Empty title="No schedule yet">
                    <p className="max-w-md text-muted">Create your first one in two minutes: say what you want to learn, until when, and when you are free.</p>
                    <Link to={{ name: "newPlan" }} className={buttonClass("primary")}>
                        <Icon name="spark" size={18} />
                        Create your first plan
                    </Link>
                </Empty>
            </>
        );
    }

    const agenda = todayAgenda(plans, clock);
    const next = nextSession(plans, clock);
    const live = plans.filter((p) => p.state !== "draft");
    const allSessions = live.flatMap((p) => p.sessions);
    const progress = progressOf(allSessions, clock);
    const streak = streakDays(allSessions, clock);
    const behind = live.find((p) => p.id === currentPlan(plans, clock)?.id && needsReplan(p, clock)) ?? live.find((p) => needsReplan(p, clock));
    const doneToday = agenda.filter((i) => i.state === "done" || i.state === "partial").length;
    const percent = agenda.length === 0 ? 0 : Math.round((doneToday / agenda.length) * 100);
    const profileOrDefault = profile ?? { name: "Student", educationLevel: null };

    return (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-14">
            <div className="contents lg:flex lg:flex-col lg:gap-6 lg:sticky lg:top-20 lg:self-start">
                <div className="max-lg:order-1">
                    <ScreenTitle eyebrow={dayLabel(clock.today)} title="Today">
                        {agenda.length > 0 && (
                            <div className="mt-3 flex items-center gap-4">
                                <div className="ring" style={{ ["--p" as string]: percent }} aria-hidden="true">
                                    <span>
                                        {doneToday}/{agenda.length}
                                    </span>
                                </div>
                                <p className="text-muted">
                                    {doneToday} of {agenda.length} sessions done{streak > 1 ? ` · ${streak} days in a row` : ""}
                                </p>
                            </div>
                        )}
                    </ScreenTitle>
                </div>

                {next && next.session.date !== clock.today && (
                    <section aria-label="Next session" data-h={hueOf(plans, next.planId)} className="flex flex-col gap-3 rounded-[28px] p-5 max-lg:order-3" style={{ background: "var(--sw)" }}>
                        <p className="eyebrow">Up next · {dayLabel(next.session.date)}</p>
                        <p className="flex flex-wrap items-baseline gap-x-3">
                            <span className="num text-5xl font-extrabold leading-none tracking-tight">{next.session.startTime}</span>
                            <span className="text-sm text-muted">{`until ${next.session.endTime} · ${minutesLabel(durationMinutes(next.session))}`}</span>
                        </p>
                        <p className="text-[13px] text-muted">{next.subject}</p>
                        <h2 className="text-xl">{next.session.title}</h2>
                        <div className="flex flex-wrap gap-2 pt-1">
                            <Link to={{ name: "session", planId: next.planId, sessionId: next.session.id }} className={buttonClass("primary")}>
                                Open the session
                            </Link>
                            <Button onClick={() => sheet.open({ planId: next.planId, sessionId: next.session.id })}>Quick view</Button>
                        </div>
                    </section>
                )}
                {!next && (
                    <Notice look="ok" title="No more sessions ahead">
                        <p className="text-sm">{progress.remaining === 0 ? "Everything planned is done or has passed." : "The next sessions are on the coming days."}</p>
                    </Notice>
                )}
                {agenda.length > 0 && (
                    <p className="text-muted max-lg:hidden">
                        Today: <span className="num font-bold text-ink">{minutesLabel(agenda.reduce((n, i) => n + durationMinutes(i.session), 0))}</span> planned, <span className="num font-bold text-ink">{minutesLabel(agenda.filter((i) => i.state === "done" || i.state === "partial").reduce((n, i) => n + durationMinutes(i.session), 0))}</span> done.
                    </p>
                )}

                <div className="flex flex-col gap-2 max-lg:order-4">
                    <p className="eyebrow">All plans, in total</p>
                <dl className="flex gap-8">
                    {[
                        ["Done", progress.done + progress.partial],
                        ["Missed", progress.missed],
                        ["Ahead", progress.remaining],
                    ].map(([label, value]) => (
                        <div key={label} className="flex flex-col-reverse">
                            <dt className="eyebrow">{label}</dt>
                            <dd className="num text-4xl font-extrabold leading-none">{value}</dd>
                        </div>
                    ))}
                </dl>
                </div>
            </div>

            <div className="flex min-w-0 flex-col gap-5 max-lg:order-2">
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
                                <Button look="primary" className="self-start" onClick={() => replan.start({ planId: behind.id, profile: profileOrDefault })}>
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
                                    <Button look="primary" onClick={() => { replan.reset(); replan.start({ planId: behind.id, profile: profileOrDefault }); }}>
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

                <section aria-label="Today" className="flex flex-col gap-2">
                    <h2 className="eyebrow">Today's rail</h2>
                    {agenda.length === 0 ? (
                        <div className="flex flex-col items-start gap-3 py-2">
                            <GhostRail />
                            <p className="text-lg font-bold">You have no sessions planned today.</p>
                            <Link to={{ name: "week" }} className={buttonClass("secondary")}>
                                See the week
                            </Link>
                        </div>
                    ) : (
                        <DayRail items={agenda} clock={clock} showNow label="Today's sessions" />
                    )}
                </section>
            </div>
        </div>
    );
}
