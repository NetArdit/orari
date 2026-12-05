import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useClock, useServices, useStoreState } from "../app/services.tsx";
import { durationMinutes } from "../domain/clock.ts";
import { sessionState } from "../domain/progress.ts";
import { useRoute } from "../router/useRoute.ts";
import type { SessionStatus } from "../storage/model.ts";
import { Link, KindLabel, Marks, Sheet, StatePill, TimeRange, buttonClass } from "./primitives.tsx";
import { hueOf } from "./subject.ts";
import { dayLabel, minutesLabel } from "./text.ts";

/* ---------- toasts ---------- */

interface ToastItem {
    id: number;
    text: string;
    actionLabel?: string;
    onAction?: () => void;
}
const ToastContext = createContext<{ show: (toast: Omit<ToastItem, "id">) => void }>({ show: () => undefined });
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);
    const next = useRef(1);
    const show = useCallback((toast: Omit<ToastItem, "id">) => {
        const id = next.current++;
        setItems((list) => [...list.slice(-2), { ...toast, id }]);
        window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 6000);
    }, []);
    const value = useMemo(() => ({ show }), [show]);
    return (
        <ToastContext.Provider value={value}>
            {children}
            <div className="toasts" role="status" aria-live="polite">
                {items.map((t) => (
                    <div key={t.id} className="toast">
                        <span>{t.text}</span>
                        {t.actionLabel && (
                            <button
                                type="button"
                                onClick={() => {
                                    t.onAction?.();
                                    setItems((list) => list.filter((x) => x.id !== t.id));
                                }}
                            >
                                {t.actionLabel}
                            </button>
                        )}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

/* ---------- marking, with a way back ---------- */

const MARK_TEXT: Record<SessionStatus, string> = { completed: "Marked done", partial: "Marked partly done", skipped: "Marked skipped", pending: "Mark cleared" };

/** Marks a session and says so, with Undo. The mark is saved by the store exactly as before. */
export function useMark() {
    const { store } = useServices();
    const { show } = useToast();
    return useCallback(
        (planId: string, sessionId: string, status: SessionStatus) => {
            const state = store.getState();
            const before = state.status === "ready" ? state.plans.find((p) => p.id === planId)?.sessions.find((s) => s.id === sessionId)?.status : undefined;
            void store.markSession(planId, sessionId, status);
            show({ text: MARK_TEXT[status], ...(before !== undefined && before !== status ? { actionLabel: "Undo", onAction: () => void store.markSession(planId, sessionId, before) } : {}) });
        },
        [store, show]
    );
}

/* ---------- the session sheet: look at a session and mark it without leaving the screen ---------- */

interface Ref {
    planId: string;
    sessionId: string;
}
const SheetContext = createContext<{ open: (ref: Ref) => void }>({ open: () => undefined });
export const useSessionSheet = () => useContext(SheetContext);

export function SessionSheetProvider({ children }: { children: ReactNode }) {
    const [ref, setRef] = useState<Ref | null>(null);
    const route = useRoute();
    useEffect(() => setRef(null), [route]);
    const open = useCallback((r: Ref) => setRef(r), []);
    const value = useMemo(() => ({ open }), [open]);
    return (
        <SheetContext.Provider value={value}>
            {children}
            <SessionSheet reference={ref} onClose={() => setRef(null)} />
        </SheetContext.Provider>
    );
}

function SessionSheet({ reference, onClose }: { reference: Ref | null; onClose: () => void }) {
    const state = useStoreState();
    const clock = useClock();
    const mark = useMark();
    const plan = state.status === "ready" && reference ? state.plans.find((p) => p.id === reference.planId) : undefined;
    const session = plan?.sessions.find((s) => s.id === reference?.sessionId);
    const hue = state.status === "ready" && plan ? hueOf(state.plans, plan.id) : 0;
    return (
        <Sheet open={Boolean(reference && plan && session)} onClose={onClose} title={session?.title ?? "Session"}>
            {plan && session && (
                <div data-h={hue} className="flex flex-col gap-5" data-testid="session-sheet">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <span className="tag" style={{ background: "var(--sw)", color: "var(--text)", boxShadow: "inset 0 0 0 1px var(--line)" }}>{plan.subject}</span>
                        <KindLabel kind={session.type} />
                        <StatePill state={sessionState(session, clock)} />
                    </div>
                    <p className="text-lg font-semibold">
                        {dayLabel(session.date)} · <TimeRange session={session} />
                        <span className="ml-2 text-sm font-medium text-muted">{minutesLabel(durationMinutes(session))}</span>
                    </p>
                    {session.goal && <p>{session.goal}</p>}
                    {session.tasks.length > 0 && (
                        <ul className="flex flex-col gap-2">
                            {session.tasks.slice(0, 5).map((task) => (
                                <li key={task} className="rounded-blk bg-sunk px-4 py-3 text-[15px]">
                                    {task}
                                </li>
                            ))}
                        </ul>
                    )}
                    <div className="flex flex-col gap-2">
                        <p className="eyebrow">How did it go?</p>
                        <Marks status={session.status} onMark={(status) => mark(plan.id, session.id, status)} label={`How it went: ${session.title}`} />
                    </div>
                    <Link to={{ name: "session", planId: plan.id, sessionId: session.id }} className={buttonClass("secondary", "self-start")}>
                        Open the session
                    </Link>
                </div>
            )}
        </Sheet>
    );
}
