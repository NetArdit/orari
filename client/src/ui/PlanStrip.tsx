import { daysBetween } from "../domain/clock.ts";
import type { Clock } from "../domain/clock.ts";
import { sessionState } from "../domain/progress.ts";
import { minutesOf } from "../domain/clock.ts";
import type { StoredPlan } from "../storage/model.ts";

/**
 * A plan as one strip of time from its first day to its last: every session is a tick where it falls, filled when done,
 * ringed when missed, faint while ahead, and a thin line marks today. Decorative: the words beside it say the same.
 */
export function PlanStrip({ plan, clock, tall = false }: { plan: Pick<StoredPlan, "startDate" | "endDate" | "sessions">; clock: Clock; tall?: boolean }) {
    const span = Math.max(1, daysBetween(plan.startDate, plan.endDate) + 1);
    const at = (date: string, minutes: number) => Math.min(99.2, Math.max(0.8, ((daysBetween(plan.startDate, date) + minutes / 1440) / span) * 100));
    const today = clock.today >= plan.startDate && clock.today <= plan.endDate ? at(clock.today, clock.minutes) : null;
    return (
        <div
            className="strip"
            aria-hidden="true"
            style={{ ...(tall ? { height: 48 } : {}), ...(span > 7 ? { backgroundImage: "linear-gradient(90deg, var(--line) 1.5px, transparent 1.5px)", backgroundSize: `${(7 / span) * 100}% 100%` } : {}) }}
        >
            {plan.sessions.map((s) => (
                <i key={s.id} data-state={sessionState(s, clock)} style={{ left: `${at(s.date, minutesOf(s.startTime))}%` }} />
            ))}
            {today !== null && <u style={{ left: `${today}%` }} />}
        </div>
    );
}
