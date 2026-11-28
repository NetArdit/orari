import { WeeklyReview } from "./Review.tsx";
import { useState } from "react";
import { addDays, byTime } from "../domain/clock.ts";
import { sessionState } from "../domain/progress.ts";
import type { AgendaItem } from "../domain/progress.ts";
import { useClock, useServices, useStoreState } from "../app/services.tsx";
import { Button, Empty, buttonClass, Link, ScreenTitle, SessionRow } from "../ui/primitives.tsx";
import { dayLabel, shortDate, weekdayShort } from "../ui/text.ts";
import type { SessionStatus } from "../storage/model.ts";

/** The Monday of the week that holds `date`. */
function mondayOf(date: string): string {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
    return addDays(date, -((weekday + 6) % 7));
}

export function WeekScreen() {
    const { store } = useServices();
    const state = useStoreState();
    const clock = useClock();
    const [offset, setOffset] = useState(0);

    if (state.status !== "ready") return null;
    if (state.plans.length === 0) {
        return (
            <>
                <ScreenTitle title="Week" />
                <Empty title="No schedule yet">
                    <Link to={{ name: "newPlan" }} className={buttonClass("primary", "self-start")}>
                        Create your first plan
                    </Link>
                </Empty>
            </>
        );
    }

    const start = addDays(mondayOf(clock.today), offset * 7);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const items: AgendaItem[] = state.plans.filter((plan) => plan.state !== "draft").flatMap((plan) =>
        plan.sessions.map((session) => ({ planId: plan.id, subject: plan.subject, session, state: sessionState(session, clock) }))
    );
    const mark = (planId: string, sessionId: string) => (status: SessionStatus) => void store.markSession(planId, sessionId, status);

    return (
        <>
            <ScreenTitle eyebrow={`${shortDate(days[0]!)} – ${shortDate(days[6]!)}`} title={offset === 0 ? "This week" : offset === -1 ? "Last week" : offset === 1 ? "Next week" : "Week"} />

            <div className="flex flex-wrap gap-2" role="group" aria-label="Week">
                <Button onClick={() => setOffset(offset - 1)}>← Previous week</Button>
                <Button onClick={() => setOffset(0)} disabled={offset === 0}>
                    This week
                </Button>
                <Button onClick={() => setOffset(offset + 1)}>Next week →</Button>
            </div>

            <div className="flex flex-col">
                {days.map((date) => {
                    const ofDay = items.filter((i) => i.session.date === date).sort((a, b) => byTime(a.session, b.session));
                    const isToday = date === clock.today;
                    return (
                        <section key={date} aria-label={dayLabel(date)} className={`grid min-w-0 gap-x-8 gap-y-1 border-t-2 py-4 md:grid-cols-[8rem_minmax(0,1fr)] ${isToday ? "border-accent" : "border-line"}`}>
                            <h2 className="flex items-baseline gap-2 md:flex-col md:gap-0">
                                <span className={`label ${isToday ? "!text-accent" : ""}`}>{weekdayShort(date)}</span>
                                <span className={`font-time text-3xl font-semibold tabular-nums ${isToday ? "text-accent" : ""}`}>{date.slice(8).replace(/^0/, "")}</span>
                                {isToday && <span className="text-xs font-semibold text-accent">today</span>}
                            </h2>
                            {ofDay.length === 0 ? (
                                <p className="py-1 text-[13px] text-muted">No sessions.</p>
                            ) : (
                                <ul className="min-w-0 xl:grid xl:grid-cols-2 xl:gap-x-8">
                                    {ofDay.map((item) => (
                                        <SessionRow key={`${item.planId}:${item.session.id}`} item={item} onMark={mark(item.planId, item.session.id)} linkTo={{ name: "session", planId: item.planId, sessionId: item.session.id }} />
                                    ))}
                                </ul>
                            )}
                        </section>
                    );
                })}
            </div>

            <WeeklyReview plans={state.plans} weekStart={days[0]!} />
        </>
    );
}
