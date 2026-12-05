import { useEffect, useState } from "react";
import { addDays, byTime, durationMinutes, minutesOf } from "../domain/clock.ts";
import { sessionState } from "../domain/progress.ts";
import type { AgendaItem } from "../domain/progress.ts";
import { useClock, useStoreState } from "../app/services.tsx";
import { DayRail } from "../ui/DayRail.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useSessionSheet } from "../ui/overlays.tsx";
import { Button, buttonClass, Empty, GhostRail, Link, ScreenTitle } from "../ui/primitives.tsx";
import { hueOf } from "../ui/subject.ts";
import { dayLabel, minutesLabel, shortDate, weekdayShort } from "../ui/text.ts";
import { WeeklyReview } from "./Review.tsx";

/** The Monday of the week that holds `date`. */
function mondayOf(date: string): string {
    const [y, m, d] = date.split("-").map(Number) as [number, number, number];
    const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
    return addDays(date, -((weekday + 6) % 7));
}

function useWide(): boolean {
    const query = "(min-width: 1024px)";
    const [wide, setWide] = useState(() => window.matchMedia(query).matches);
    useEffect(() => {
        const list = window.matchMedia(query);
        const on = () => setWide(list.matches);
        list.addEventListener("change", on);
        return () => list.removeEventListener("change", on);
    }, []);
    return wide;
}

// 88 px an hour makes a 30-minute session exactly 44 px tall, the smallest touch target.
const PX_PER_HOUR = 88;

/** Sessions that overlap in time sit side by side in the column instead of on top of each other. */
function lanesOf(list: AgendaItem[]) {
    const out: { item: AgendaItem; lane: number; lanes: number }[] = [];
    let cluster: typeof out = [];
    let clusterEnd = -1;
    let laneEnds: number[] = [];
    const flush = () => {
        for (const c of cluster) c.lanes = laneEnds.length;
        out.push(...cluster);
        cluster = [];
        laneEnds = [];
    };
    for (const item of list) {
        const start = minutesOf(item.session.startTime);
        const end = minutesOf(item.session.endTime);
        if (cluster.length && start >= clusterEnd) {
            flush();
            clusterEnd = -1;
        }
        let lane = laneEnds.findIndex((e) => e <= start);
        if (lane < 0) {
            lane = laneEnds.length;
            laneEnds.push(end);
        } else laneEnds[lane] = end;
        clusterEnd = Math.max(clusterEnd, end);
        cluster.push({ item, lane, lanes: 1 });
    }
    flush();
    return out;
}

export function WeekScreen() {
    const state = useStoreState();
    const clock = useClock();
    const sheet = useSessionSheet();
    const wide = useWide();
    const [offset, setOffset] = useState(0);
    const [picked, setPicked] = useState<string | null>(null);

    if (state.status !== "ready") return null;
    if (state.plans.length === 0) {
        return (
            <>
                <ScreenTitle title="Week" />
                <Empty title="No schedule yet">
                    <Link to={{ name: "newPlan" }} className={buttonClass("primary")}>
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
    const ofDay = (date: string) => items.filter((i) => i.session.date === date).sort((a, b) => byTime(a.session, b.session));
    const selected = picked && days.includes(picked) ? picked : days.includes(clock.today) ? clock.today : days[0]!;

    const goto = (next: number) => {
        setOffset(next);
        setPicked(null);
    };

    // The hours the grid shows: from the earliest start to the latest end of the week, never fewer than ten.
    const all = days.flatMap(ofDay);
    let from = all.length ? Math.floor(Math.min(...all.map((i) => minutesOf(i.session.startTime))) / 60) : 8;
    let to = all.length ? Math.ceil(Math.max(...all.map((i) => minutesOf(i.session.endTime))) / 60) : 18;
    if (to - from < 10) to = Math.min(24, from + 10);
    if (to - from < 10) from = Math.max(0, to - 10);
    const gridHeight = (to - from) * PX_PER_HOUR;
    const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i);

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <ScreenTitle eyebrow={`${shortDate(days[0]!)} – ${shortDate(days[6]!)}`} title={offset === 0 ? "This week" : offset === -1 ? "Last week" : offset === 1 ? "Next week" : "Week"} />
                <div className="flex items-center gap-2" role="group" aria-label="Week">
                    <Button look="icon" aria-label="Previous week" onClick={() => goto(offset - 1)}>
                        <Icon name="left" />
                    </Button>
                    <Button onClick={() => goto(0)} disabled={offset === 0}>
                        This week
                    </Button>
                    <Button look="icon" aria-label="Next week" onClick={() => goto(offset + 1)}>
                        <Icon name="right" />
                    </Button>
                </div>
            </div>

            {wide ? (
                <div className="wgrid" role="group" aria-label="Week grid">
                    <div />
                    {days.map((date) => (
                        <h2 key={date} className={`flex flex-col items-center pb-2 ${date === clock.today ? "text-now" : ""}`}>
                            <span className="eyebrow !text-inherit">{weekdayShort(date)}</span>
                            <span className="num text-2xl">{date.slice(8).replace(/^0/, "")}</span>
                        </h2>
                    ))}
                    <div className="relative" style={{ height: gridHeight }} aria-hidden="true">
                        {hours.map((h, i) => (
                            <span key={h} className="num absolute right-2 -translate-y-1/2 text-xs text-muted" style={{ top: i * PX_PER_HOUR }}>
                                {String(h).padStart(2, "0")}:00
                            </span>
                        ))}
                    </div>
                    {days.map((date) => (
                        <section key={date} aria-label={dayLabel(date)} className="wgrid-col" data-today={date === clock.today} style={{ height: gridHeight }}>
                            {hours.map((h, i) => (
                                <span key={h} className="wgrid-hour" style={{ top: i * PX_PER_HOUR }} aria-hidden="true" />
                            ))}
                            {date === clock.today && clock.minutes >= from * 60 && clock.minutes <= to * 60 && (
                                <span aria-hidden="true" className="absolute inset-x-0 z-10 h-0.5 bg-now" style={{ top: ((clock.minutes - from * 60) / 60) * PX_PER_HOUR }} />
                            )}
                            {lanesOf(ofDay(date)).map(({ item, lane, lanes }) => {
                                const top = ((minutesOf(item.session.startTime) - from * 60) / 60) * PX_PER_HOUR;
                                const height = Math.max(44, (durationMinutes(item.session) / 60) * PX_PER_HOUR - 2);
                                const lines = Math.max(1, Math.floor((height - 24) / 15));
                                return (
                                    <button
                                        key={`${item.planId}:${item.session.id}`}
                                        type="button"
                                        className="wgrid-ev"
                                        data-state={item.state}
                                        data-h={hueOf(state.plans, item.planId)}
                                        style={{ top, height, left: `calc(${(lane / lanes) * 100}% + 3px)`, right: "auto", width: `calc(${100 / lanes}% - 6px)` }}
                                        aria-haspopup="dialog"
                                        title={item.session.title}
                                        aria-label={`${item.session.title}, ${item.session.startTime} to ${item.session.endTime}, ${item.subject}`}
                                        onClick={() => sheet.open({ planId: item.planId, sessionId: item.session.id })}
                                    >
                                        <span className="num block font-semibold">{item.session.startTime}</span>
                                        <span className="block font-semibold" style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: lines, overflow: "hidden" }}>
                                            {item.session.title}
                                        </span>
                                    </button>
                                );
                            })}
                        </section>
                    ))}
                </div>
            ) : (
                <>
                    <div className="ribbon" role="group" aria-label="Days of the week">
                        {days.map((date) => {
                            const day = ofDay(date);
                            const longest = Math.max(60, ...day.map((i) => durationMinutes(i.session)));
                            return (
                                <button key={date} type="button" aria-pressed={date === selected} data-today={date === clock.today} aria-label={`${dayLabel(date)}, ${day.length} ${day.length === 1 ? "session" : "sessions"}`} onClick={() => setPicked(date)}>
                                    <span className="w">{weekdayShort(date)}</span>
                                    <span className="d">{date.slice(8).replace(/^0/, "")}</span>
                                    <span className="load" aria-hidden="true">
                                        {day.slice(0, 4).map((i) => (
                                            <i key={i.session.id} data-h={hueOf(state.plans, i.planId)} style={{ height: Math.max(4, Math.round((durationMinutes(i.session) / longest) * 14)) }} />
                                        ))}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                    <section aria-label={dayLabel(selected)} className="flex flex-col gap-3">
                        <h2 className="text-2xl">
                            {dayLabel(selected)}
                            {selected === clock.today && <span className="tag ml-3 align-middle" data-look="now">today</span>}
                        </h2>
                        {ofDay(selected).length === 0 ? (
                            <div className="flex flex-col items-start gap-2 py-2">
                                <GhostRail />
                                <p className="text-muted">No sessions.</p>
                            </div>
                        ) : (
                            <DayRail items={ofDay(selected)} clock={clock} showNow={selected === clock.today} label={`Sessions on ${dayLabel(selected)}`} />
                        )}
                        <p className="text-[13px] text-muted">
                            {ofDay(selected).length > 0 ? `${minutesLabel(ofDay(selected).reduce((n, i) => n + durationMinutes(i.session), 0))} planned.` : ""}
                        </p>
                    </section>
                </>
            )}

            <WeeklyReview plans={state.plans} weekStart={days[0]!} />
        </>
    );
}
