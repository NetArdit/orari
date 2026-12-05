import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* WCAG 2.x contrast of the colour tokens in styles.css, in light (paper) and dark (midnight). */

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

function palette(selector: string): Record<string, string> {
    const start = css.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`no block for ${selector}`);
    const body = css.slice(start, css.indexOf("}", start));
    const tokens: Record<string, string> = {};
    for (const match of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) tokens[match[1]!] = match[2]!;
    return tokens;
}

function luminance(hex: string): number {
    const channel = (i: number) => {
        const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function ratio(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
}

const PALETTES: Array<[string, string]> = [
    ["light", '[data-theme="light"]'],
    ["dark", '[data-theme="dark"]'],
];

const HUES = ["h0", "h1", "h2", "h3", "h4", "h5"];

/* Text on the surface it is drawn on. Body-size text needs 4.5. */
const PAIRS: Array<[string, string]> = [
    ["text", "page"], ["text", "surface"], ["text", "sunk"],
    ["muted", "page"], ["muted", "surface"], ["muted", "sunk"],
    ["now", "page"], ["now", "surface"], ["now", "now-wash"], ["text", "now-wash"],
    ["on-primary", "primary"], ["primary", "surface"], ["primary", "page"], ["now", "sunk"], ["bad", "sunk"], ["ok", "surface"],
    ["ok", "ok-wash"], ["warn", "warn-wash"], ["bad", "bad-wash"], ["ok", "surface"], ["bad", "surface"], ["bad", "page"],
    ["text", "ok-wash"], ["text", "warn-wash"], ["text", "bad-wash"],
    ...HUES.flatMap((h) => [["text", `${h}-wash`], ["muted", `${h}-wash`]] as Array<[string, string]>),
];

/* Boundaries of controls (inputs, chips, the check circle) and the focus colour must reach 3:1 against every surface they
   sit on (WCAG 1.4.11), and each subject hue must stand out from its own wash and from the white surface (the spine of a
   block, the tick on a plan strip). The decorative `line` token is not used for a control's edge. */
const NON_TEXT: Array<[string, string]> = ["page", "surface", "sunk"].flatMap(
    (bg) => [["control", bg], ["focus", bg], ["primary", bg], ["now", bg]] as Array<[string, string]>,
);
NON_TEXT.push(["bad", "bad-wash"], ["ok", "ok-wash"], ["bad", "sunk"]);
for (const h of HUES) NON_TEXT.push([h, `${h}-wash`], [h, "surface"]);

describe.each(PALETTES)("non-text contrast, %s", (_name, selector) => {
    const tokens = palette(selector);
    it.each(NON_TEXT)("%s against %s is at least 3:1", (foreground, background) => {
        expect(tokens[foreground], `${foreground} missing`).toBeDefined();
        expect(ratio(tokens[foreground]!, tokens[background]!)).toBeGreaterThanOrEqual(3);
    });
});

describe.each(PALETTES)("contrast, %s", (_name, selector) => {
    const tokens = palette(selector);
    it.each(PAIRS)("%s on %s is at least 4.5:1", (foreground, background) => {
        const fg = tokens[foreground];
        const bg = tokens[background];
        expect(fg, `${foreground} missing`).toBeDefined();
        expect(bg, `${background} missing`).toBeDefined();
        expect(ratio(fg!, bg!)).toBeGreaterThanOrEqual(4.5);
    });
});
