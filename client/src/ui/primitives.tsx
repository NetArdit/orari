import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { hrefFor } from "../router/routes.ts";
import type { Route } from "../router/routes.ts";
import { handleLinkClick } from "../router/useRoute.ts";
import type { SessionState } from "../domain/progress.ts";
import type { SessionStatus, StoredSession } from "../storage/model.ts";
import { Icon } from "./Icon.tsx";
import { KIND_LABELS, MARKS, STATE_LABELS } from "./text.ts";

type LinkTarget = Exclude<Route, { name: "notFound" }>;

export function Link({ to, className, children, ...rest }: { to: LinkTarget; className?: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href" | "onClick">) {
    return (
        <a href={hrefFor(to)} onClick={handleLinkClick} className={className} {...rest}>
            {children}
        </a>
    );
}

const LOOKS = { primary: "btn btn-primary", secondary: "btn btn-secondary", quiet: "btn btn-quiet", danger: "btn btn-danger", icon: "btn btn-icon" } as const;

export function buttonClass(look: keyof typeof LOOKS, extra = ""): string {
    return `${LOOKS[look]} ${extra}`.trim();
}

export function Button({ look = "secondary", className = "", ...rest }: { look?: keyof typeof LOOKS } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
    return <button type="button" className={buttonClass(look, className)} {...rest} />;
}

const BANNER_ICON = { info: "spark", warn: "alert", bad: "alert", ok: "check" } as const;

/** A message with a title, an icon and a tint: the meaning is in the words and the icon, not the colour alone. */
export function Notice({ look = "info", title, children, role }: { look?: keyof typeof BANNER_ICON; title: string; children?: ReactNode; role?: "alert" | "status" }) {
    return (
        <div role={role} data-look={look} className="banner">
            <p className="banner-title">
                <Icon name={BANNER_ICON[look]} size={20} />
                <span>{title}</span>
            </p>
            {children}
        </div>
    );
}

export function KindLabel({ kind }: { kind: StoredSession["type"] }) {
    return (
        <span className="kind" data-kind={kind}>
            {KIND_LABELS[kind]}
        </span>
    );
}

const STATE_TAG: Partial<Record<SessionState, string>> = { done: "ok", partial: "ok", missed: "bad", late: "warn", now: "now" };

export function StatePill({ state }: { state: SessionState }) {
    const label = STATE_LABELS[state];
    if (!label) return null;
    return (
        <span className="tag" data-look={STATE_TAG[state]}>
            {state === "done" ? "✓ " : ""}
            {label}
        </span>
    );
}

/** The three ways to mark a session. Pressing the one already chosen clears it. */
export function Marks({ status, onMark, label }: { status: SessionStatus; onMark: (next: SessionStatus) => void; label: string }) {
    return (
        <div role="group" aria-label={label} className="seg">
            {MARKS.map((mark) => (
                <button key={mark.status} type="button" className="chip" aria-pressed={status === mark.status} onClick={() => onMark(status === mark.status ? "pending" : mark.status)}>
                    {status === mark.status ? <Icon name="check" size={16} /> : null}
                    {mark.label}
                </button>
            ))}
        </div>
    );
}

export function TimeRange({ session, className = "" }: { session: Pick<StoredSession, "startTime" | "endTime">; className?: string }) {
    return (
        <span className={`num ${className}`}>
            {session.startTime}
            <span aria-hidden="true">–</span>
            <span className="sr-only"> until </span>
            {session.endTime}
        </span>
    );
}

/** The title of a screen: a small line above, the heading, and whatever belongs under it. */
export function ScreenTitle({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
    return (
        <header className="flex flex-col gap-1.5">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1 className="text-[28px] sm:text-4xl">{title}</h1>
            {children}
        </header>
    );
}

/** Three ghost blocks on a ghost rail: what an empty screen would hold. Decorative. */
export function GhostRail({ className = "" }: { className?: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 160 110" className={`h-auto w-40 text-control ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M30 6v98" opacity="0.5" />
            <circle cx="30" cy="22" r="6" fill="var(--page)" />
            <rect x="48" y="8" width="100" height="28" rx="10" strokeDasharray="5 6" />
            <circle cx="30" cy="58" r="6" fill="var(--page)" />
            <rect x="48" y="44" width="76" height="28" rx="10" strokeDasharray="5 6" />
            <circle cx="30" cy="92" r="6" fill="var(--page)" />
            <rect x="48" y="80" width="90" height="22" rx="10" strokeDasharray="5 6" />
        </svg>
    );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
    return (
        <section className="flex flex-col items-start gap-4 py-4 sm:py-8">
            <GhostRail />
            <h2 className="text-2xl">{title}</h2>
            {children}
        </section>
    );
}

/** Loading: the shape of what is coming, not a spinner. */
export function RailSkeleton() {
    return (
        <div role="status" aria-label="Loading" className="flex flex-col gap-3 py-2">
            <div className="skeleton h-12 w-2/3" />
            {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-24 w-full" style={{ opacity: 1 - i * 0.2 }} />
            ))}
            <span className="sr-only">Loading…</span>
        </div>
    );
}

/** A native modal dialog: focus is trapped and returned, Esc closes it, and a tap on the dim area closes it. A bottom sheet on a phone, a side panel on a laptop. */
export function Sheet({ open, onClose, title, children, kind = "side" }: { open: boolean; onClose: () => void; title: string; children: ReactNode; kind?: "side" | "center" }) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);
    return (
        <dialog
            ref={ref}
            className="sheet"
            data-kind={kind}
            aria-label={title}
            onClose={onClose}
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            {open && (
                <div className="flex flex-col gap-5 px-5 pb-8 pt-1 sm:px-7 sm:pt-6">
                    <div className="sheet-grip" aria-hidden="true" />
                    <div className="flex items-start justify-between gap-3">
                        <h2 className="text-xl leading-tight">{title}</h2>
                        <button type="button" className="btn btn-icon -mr-1 -mt-1 shrink-0" aria-label="Close" onClick={onClose}>
                            <Icon name="x" />
                        </button>
                    </div>
                    {children}
                </div>
            )}
        </dialog>
    );
}

/** After a refusal that sign-in or e-mail confirmation would fix: the way there, not just the message. */
export function AccountRecovery({ kind }: { kind: string }) {
    if (kind === "unauthenticated" || kind === "invalid_credentials") {
        return (
            <p className="text-sm">
                <Link to={{ name: "signIn" }} className="font-semibold underline underline-offset-2">Sign in</Link>
            </p>
        );
    }
    if (kind === "unverified") {
        return (
            <p className="text-sm">
                <Link to={{ name: "me" }} className="font-semibold underline underline-offset-2">Open settings to confirm your e-mail</Link>
            </p>
        );
    }
    return null;
}
