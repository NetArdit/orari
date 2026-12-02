/** One small icon set, drawn here so nothing is downloaded: 24 px grid, 2 px round strokes. Always decorative; the control that holds an icon carries the name. */
const PATHS = {
    today: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.2 2",
    week: "M5 4v16M9.7 4v16M14.3 4v16M19 4v16",
    plus: "M12 5v14M5 12h14",
    plans: "M4 7h16M4 12h10M4 17h13",
    me: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20a7.5 7.5 0 0115 0",
    search: "M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4",
    check: "M5 12.5l4.5 4.5L19 7.5",
    left: "M15 5l-7 7 7 7",
    right: "M9 5l7 7-7 7",
    down: "M6 9l6 6 6-6",
    x: "M6 6l12 12M18 6L6 18",
    bell: "M6 17v-6a6 6 0 1112 0v6l1.5 2h-15zM10 21h4",
    sun: "M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
    moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
    trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
    download: "M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14",
    undo: "M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3",
    calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
    spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z",
    arrow: "M5 12h14M13 6l6 6-6 6",
    edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
    alert: "M12 4l9 16H3zM12 10v4M12 17h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, className = "" }: { name: IconName; size?: number; className?: string }) {
    return (
        <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={PATHS[name]} />
        </svg>
    );
}
