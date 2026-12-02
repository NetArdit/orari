import { useStoreState } from "../app/services.tsx";
import { durationMinutes, minutesOf } from "../domain/clock.ts";
import type { Clock } from "../domain/clock.ts";
import type { AgendaItem } from "../domain/progress.ts";
import { Icon } from "./Icon.tsx";
import { useMark, useSessionSheet } from "./overlays.tsx";
import { KindLabel, StatePill, TimeRange } from "./primitives.tsx";
import { hueOf } from "./subject.ts";
import { minutesLabel } from "./text.ts";

/** One session as a block: tinted by its subject, as tall as it is long, with a tick to mark it done and a tap to open it in a sheet. */
export function SessionBlock({ item, hue, withTime = false, height }: { item: AgendaItem; hue: number; withTime?: boolean; height?: number }) {
    const sheet = useSessionSheet();
    const mark = useMark();
    const { session, state, subject, planId } = item;
    const minutes = durationMinutes(session);
    const elapsed = state === "now" ? Math.min(1, Math.max(0, (nowMinutes() - minutesOf(session.startTime)) / Math.max(1, minutes))) : 0;
    return (
        <div className="sess rise" data-state={state} data-h={hue} style={{ ["--bh" as string]: `${height ?? Math.round(Math.min(190, Math.max(76, minutes * 1.2)))}px` }}>
            <button type="button" className="sess-main" aria-haspopup="dialog" onClick={() => sheet.open({ planId, sessionId: session.id })}>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <KindLabel kind={session.type} />
                    <StatePill state={state} />
                </span>
                <span className="sess-title">{session.title}</span>
                <span className="sess-meta">
                    {subject} · {withTime ? <TimeRange session={session} /> : minutesLabel(minutes)}
                </span>
            </button>
            <button type="button" className="sess-check" aria-pressed={session.status === "completed"} aria-label={`Done: ${session.title}`} onClick={() => mark(planId, session.id, session.status === "completed" ? "pending" : "completed")}>
                <Icon name="check" size={22} />
            </button>
            {state === "now" && (
                <div className="sess-progress" aria-hidden="true">
                    <i style={{ width: `${Math.round(elapsed * 100)}%` }} />
                </div>
            )}
        </div>
    );
}

function nowMinutes(): number {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/**
 * A day as a vertical rail of time. The start of each block is on the left, a line runs through the day, blocks are as tall
 * as the session is long, free gaps between them are named, and on today a "now" line sits where the clock is.
 */
export function DayRail({ items, clock, showNow, label }: { items: AgendaItem[]; clock: Clock; showNow: boolean; label: string }) {
    const state = useStoreState();
    const plans = state.status === "ready" ? state.plans : [];
    const rows: React.ReactNode[] = [];
    // Where the clock is: inside the first session that has not ended yet if it has started, before it if it has not,
    // after the last one if all have ended. Items are in start order, so the first session still running or ahead decides.
    const at = showNow ? items.findIndex((i) => minutesOf(i.session.endTime) > clock.minutes) : -1;
    const inside = at >= 0 && minutesOf(items[at]!.session.startTime) <= clock.minutes;
    items.forEach((item, i) => {
        const start = minutesOf(item.session.startTime);
        const end = minutesOf(item.session.endTime);
        const prevEnd = i > 0 ? minutesOf(items[i - 1]!.session.endTime) : null;
        if (showNow && at === i && !inside) rows.push(<NowRow key="now" minutes={clock.minutes} />);
        if (prevEnd !== null && start - prevEnd >= 20) {
            const gap = start - prevEnd;
            rows.push(
                <li key={`gap-${i}`} className="rail-gap" style={{ minHeight: Math.round(Math.min(96, Math.max(30, gap * 0.45))) }} aria-label={`${minutesLabel(gap)} free`}>
                    <span>{minutesLabel(gap)} free</span>
                </li>
            );
        }
        const hue = hueOf(plans, item.planId);
        const elapsed = showNow && inside && at === i ? Math.min(1, Math.max(0, (clock.minutes - start) / Math.max(1, end - start))) : null;
        rows.push(
            <li key={`${item.planId}:${item.session.id}`} className="rail-row" data-state={item.state} data-h={hue}>
                <div className="rail-time">
                    {item.session.startTime}
                    <small>{hhmm(end)}</small>
                </div>
                <span className="rail-node" aria-hidden="true">
                    {(item.state === "done" || item.state === "partial") && <Icon name="check" size={10} />}
                </span>
                <SessionBlock item={item} hue={hue} />
                {elapsed !== null && <NowRow minutes={clock.minutes} inside={elapsed} />}
            </li>
        );
    });
    if (showNow && at === -1) rows.push(<NowRow key="now" minutes={clock.minutes} />);
    return (
        <ol className="rail" aria-label={label}>
            {rows}
        </ol>
    );
}

/** The "now" line. Between sessions it is a row of its own; inside the session that is running it is drawn across that block at the elapsed share of its height. */
function NowRow({ minutes, inside }: { minutes: number; inside?: number }) {
    const style = inside === undefined ? undefined : ({ ["--e" as string]: inside } as React.CSSProperties);
    const content = (
        <>
            <b>{hhmm(minutes)}</b>
            <i aria-hidden="true" />
            <u aria-hidden="true" />
        </>
    );
    return inside === undefined ? (
        <li className="rail-now" aria-label={`Now, ${hhmm(minutes)}`}>
            {content}
        </li>
    ) : (
        <div className="rail-now" data-inside="" style={style} role="img" aria-label={`Now, ${hhmm(minutes)}, in this session`}>
            {content}
        </div>
    );
}
