import type { StoredPlan } from "../storage/model.ts";

/** Each plan is one subject and keeps one of six hues (0 to 5), by its place in creation order, so two plans do not share a hue until there are seven. */
export function hueOf(plans: readonly Pick<StoredPlan, "id" | "createdAt">[], planId: string): number {
    const sorted = [...plans].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const at = sorted.findIndex((p) => p.id === planId);
    return (at < 0 ? 0 : at) % 6;
}
