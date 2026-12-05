import { useEffect, useMemo, useState } from "react";
import { createParseFlow, createPlanFlow } from "../state/flows.ts";
import { clockFrom } from "../domain/clock.ts";
import { applyPlanDefaults, buildPlanInputs, emptyPlanForm, errorsAt, LIMITS, WEEKDAYS } from "../domain/planForm.ts";
import type { CommitmentDraft, CommitmentKind, Difficulty, Energy, PlanFormState, PlanMode, Weekday } from "../domain/planForm.ts";
import { navigate } from "../router/useRoute.ts";
import { useFlow, useServices, useStoreState } from "../app/services.tsx";
import { Field, INPUT } from "../ui/forms.tsx";
import { Icon } from "../ui/Icon.tsx";
import { AccountRecovery, Button, Notice, ScreenTitle } from "../ui/primitives.tsx";
import type { FieldError } from "../api/types.ts";

const WEEKDAY_NAMES: Record<Weekday, string> = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const WEEKDAY_SHORT: Record<Weekday, string> = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" };
const MODES: [PlanMode, string][] = [["general", "General"], ["exam", "Exam"], ["new_subject", "New subject"], ["project", "Project"], ["assignment", "Assignment"], ["certification", "Certification"], ["skill", "Skill"], ["revision", "Revision"]];
const DIFFICULTIES: [Difficulty, string][] = [["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]];
const COMMITMENT_KINDS: [CommitmentKind, string][] = [["work", "Work"], ["school", "School"], ["commute", "Commute"], ["meal", "Meal"], ["sleep", "Sleep"], ["family", "Family"], ["gym", "Gym"], ["other", "Other"]];
const ENERGY: [Energy | "", string][] = [["", "—"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]];
const EXAMPLES = ["I have my Maths exam on 30 October, chapters 3 to 5. I work from 9 to 5. I don't want to study on Sundays.", "Learn the basics of Spanish in six weeks, half an hour a day, mostly in the evening.", "Finish my project report by Friday. I am free after 6 pm on weekdays."];

function Select<T extends string>({ value, options, onChange, ...rest }: { value: T; options: [T, string][]; onChange: (value: T) => void } & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange">) {
    return (
        <select {...rest} value={value} onChange={(e) => onChange(e.target.value as T)} className={INPUT}>
            {options.map(([v, label]) => (
                <option key={v} value={v}>
                    {label}
                </option>
            ))}
        </select>
    );
}

/** A choice among a few words, shown as chips: one is chosen, and the chosen one carries a check, not only a colour. */
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }) {
    return (
        <div role="radiogroup" aria-label={label} className="seg">
            {options.map(([v, text]) => (
                <button key={v} type="button" role="radio" aria-checked={value === v} className="chip" onClick={() => onChange(v)}>
                    {value === v && <Icon name="check" size={16} />}
                    {text}
                </button>
            ))}
        </div>
    );
}

/** Where the person is in making a plan. */
function Steps({ current }: { current: 1 | 2 | 3 }) {
    const steps = ["Describe", "Check", "Create"];
    return (
        <ol aria-label="Steps" className="flex items-center gap-2 text-[13px] font-semibold">
            {steps.map((name, i) => (
                <li key={name} aria-current={current === i + 1 ? "step" : undefined} className="flex items-center gap-2">
                    <span className={`num grid size-7 place-items-center rounded-md ${current === i + 1 ? "bg-primary text-on-primary" : current > i + 1 ? "bg-ok-wash text-ok" : "bg-sunk text-muted"}`}>{current > i + 1 ? <Icon name="check" size={14} /> : i + 1}</span>
                    <span className={current === i + 1 ? "" : "text-muted"}>{name}</span>
                    {i < steps.length - 1 && <span aria-hidden="true" className="mx-1 h-0.5 w-6 rounded bg-line" />}
                </li>
            ))}
        </ol>
    );
}

export function NewPlanScreen() {
    const { api, store } = useServices();
    const state = useStoreState();
    const parse = useMemo(() => createParseFlow({ api, store }), [api, store]);
    const create = useMemo(() => createPlanFlow({ api, store }), [api, store]);
    const parseState = useFlow(parse);
    const createState = useFlow(create);

    const today = clockFrom(new Date()).today;
    const [step, setStep] = useState<"describe" | "check">("describe");
    const [text, setText] = useState("");
    const [form, setForm] = useState<PlanFormState>(() => emptyPlanForm(today));
    const [questions, setQuestions] = useState<string[]>([]);
    const [newDate, setNewDate] = useState("");
    const [activeDay, setActiveDay] = useState<Weekday>("mon");

    const update = (change: (draft: PlanFormState) => void) =>
        setForm((previous) => {
            const next = structuredClone(previous);
            change(next);
            return next;
        });

    const profile = state.status === "ready" && state.profile ? state.profile : { name: "Student", educationLevel: null };

    // What the AI read becomes the form, once, with what the person left out filled in. When that is enough for a
    // plan, the plan is made at once: a short description is all it takes. Otherwise the form is shown to be completed.
    useEffect(() => {
        if (parseState.status !== "done") return;
        const completed = applyPlanDefaults(parseState.result.form, today);
        setForm(completed);
        setQuestions([]);
        setStep("check");
        parse.reset();
        if (buildPlanInputs(completed).ok) create.start({ form: completed, profile });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [parseState, parse]);

    // A created plan: go to it.
    useEffect(() => {
        if (createState.status === "done") navigate({ name: "plan", planId: createState.result.planId });
    }, [createState]);

    const fieldErrors: FieldError[] = createState.status === "failed" && "fields" in createState.failure && createState.failure.fields ? createState.failure.fields : [];
    const at = (path: string) => errorsAt(fieldErrors, path);
    const creating = createState.status === "working";

    if (step === "describe") {
        const failure = parseState.status === "failed" ? parseState.failure : null;
        const working = parseState.status === "working";
        return (
            <>
                <Steps current={1} />
                <ScreenTitle eyebrow="New plan" title="What do you want to learn?" />
                <p className="text-lg text-muted">Write it as if you were telling a friend: the subject, until when, and when you are free. Anything you leave out, the AI works out for you and builds the plan right away.</p>

                <Field label="Your description" hint="Don't worry about spelling.">
                    {(props) => <textarea {...props} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} rows={7} className={`${INPUT} !rounded-ctl text-lg`} placeholder="e.g. I have my Maths exam on 30 October, chapters 3 to 5. I work from 9 to 5. I don't want to study on Sundays." />}
                </Field>
                <div className="flex flex-col gap-2">
                    <p className="eyebrow">Or start from an example</p>
                    <div className="seg">
                        {EXAMPLES.map((example) => (
                            <button key={example} type="button" className="chip !h-auto !min-h-11 !w-full !justify-start !rounded-blk !py-2.5 text-left" onClick={() => setText(example)}>
                                {example}
                            </button>
                        ))}
                    </div>
                </div>

                {failure && (
                    <Notice look="bad" role="alert" title={failure.message}>
                        <AccountRecovery kind={failure.kind} />
                        {failure.kind !== "invalid" && "retryAfterSeconds" in failure && failure.retryAfterSeconds ? <p className="text-sm">Try again in {failure.retryAfterSeconds} seconds.</p> : null}
                    </Notice>
                )}

                {working ? (
                    <div role="status" className="flex flex-col gap-3">
                        <div className="flex flex-col gap-2" aria-hidden="true">
                            <div className="skeleton h-10 w-1/2" />
                            <div className="skeleton h-10 w-3/4" />
                        </div>
                        <p className="text-muted">Reading your description… this usually takes under a minute.</p>
                        <Button className="self-start" onClick={() => parse.cancel()}>
                            Stop
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        <Button look="primary" onClick={() => parse.start(text)}>
                            <Icon name="spark" size={18} />
                            Continue
                        </Button>
                        <Button look="quiet" onClick={() => { setForm(emptyPlanForm(today)); setStep("check"); }}>
                            I'd rather fill it in myself
                        </Button>
                    </div>
                )}
                <p className="text-[13px] text-muted">The text you write is sent to an outside AI service to be read. Do not write anything you would not share with others.</p>
            </>
        );
    }

    const entry = form.days[activeDay];
    const idxOf = (day: Weekday) => WEEKDAYS.filter((x) => form.days[x].mode !== "unset").indexOf(day);

    return (
        <form
            className="flex flex-col gap-7"
            onSubmit={(event) => {
                event.preventDefault();
                create.reset();
                create.start({ form, profile });
            }}
            noValidate
        >
            <Steps current={creating ? 3 : 2} />
            <ScreenTitle eyebrow="New plan" title="Did we understand you correctly?">
                <p className="text-muted">Correct anything that is off, then create the schedule.</p>
            </ScreenTitle>

            {questions.length > 0 && (
                <Notice look="warn" title="The AI wanted to know:">
                    <ul className="ml-5 list-disc text-sm">
                        {questions.map((q) => (
                            <li key={q}>{q}</li>
                        ))}
                    </ul>
                    <p className="text-[13px]">Answer by changing the fields below.</p>
                </Notice>
            )}

            {createState.status === "failed" && fieldErrors.length === 0 && (
                <Notice look="bad" role="alert" title={createState.failure.message}>
                    <AccountRecovery kind={createState.failure.kind} />
                    {"retryAfterSeconds" in createState.failure && createState.failure.retryAfterSeconds ? <p className="text-sm">Try again in {createState.failure.retryAfterSeconds} seconds.</p> : null}
                </Notice>
            )}
            {fieldErrors.length > 0 && (
                <Notice look="bad" role="alert" title="Some fields need fixing">
                    <ul className="ml-5 list-disc text-sm">
                        {fieldErrors.map((e, i) => (
                            <li key={`${e.path}:${i}`}>{e.message}</li>
                        ))}
                    </ul>
                </Notice>
            )}

            <section className="panel flex flex-col gap-4">
                <h2 className="text-xl">What and when</h2>
                <Field label="Subject" errors={at("subject")}>
                    {(props) => <input {...props} type="text" value={form.subject} maxLength={120} onChange={(e) => update((d) => void (d.subject = e.target.value))} className={INPUT} />}
                </Field>
                <Field label="What it covers" hint="Chapters, pages, topics." errors={at("materialAmount")}>
                    {(props) => <input {...props} type="text" value={form.material} maxLength={200} onChange={(e) => update((d) => void (d.material = e.target.value))} className={INPUT} />}
                </Field>
                <Field label="What you want to achieve" errors={at("goal")}>
                    {(props) => <input {...props} type="text" value={form.goal} maxLength={300} onChange={(e) => update((d) => void (d.goal = e.target.value))} className={INPUT} />}
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Kind of plan">{(props) => <Select {...props} value={form.planMode} options={MODES} onChange={(v) => update((d) => void (d.planMode = v))} />}</Field>
                    <Field label="Difficulty">{(props) => <Select {...props} value={form.difficulty} options={DIFFICULTIES} onChange={(v) => update((d) => void (d.difficulty = v))} />}</Field>
                    <Field label="From" errors={at("startDate")}>
                        {(props) => <input {...props} type="date" value={form.startDate} onChange={(e) => update((d) => void (d.startDate = e.target.value))} className={INPUT} />}
                    </Field>
                    <Field label="Until" errors={at("endDate")} hint="Optional: leave it empty and the plan runs four weeks.">
                        {(props) => <input {...props} type="date" value={form.endDate} onChange={(e) => update((d) => void (d.endDate = e.target.value))} className={INPUT} />}
                    </Field>
                    <Field label="How long a session lasts" hint="Optional." errors={at("sessionPreferenceMinutes")}>
                        {(props) => (
                            <select {...props} value={form.sessionMinutes ?? ""} onChange={(e) => update((d) => void (d.sessionMinutes = e.target.value ? Number(e.target.value) : null))} className={INPUT}>
                                <option value="">Let the plan decide</option>
                                {[25, 30, 45, 60, 90, 120].map((m) => (
                                    <option key={m} value={m}>
                                        {m} minutes
                                    </option>
                                ))}
                            </select>
                        )}
                    </Field>
                </div>
            </section>

            <fieldset className="panel flex flex-col gap-4">
                <legend className="mb-3 text-xl font-semibold">When you are free</legend>
                <p className="text-[13px] text-muted">For each day choose: leave it unset, mark the hours when you study, or mark a rest day. If no day is set, any day can be planned.</p>
                {errorsAt(fieldErrors, "weeklyAvailability").length > 0 && at("weeklyAvailability").map((m) => <p key={m} className="text-[13px] font-semibold text-bad">{m}</p>)}
                <div className="ribbon" role="group" aria-label="Pick a day">
                    {WEEKDAYS.map((day) => {
                        const mode = form.days[day].mode;
                        return (
                            <button key={day} type="button" aria-pressed={activeDay === day} aria-label={`${WEEKDAY_NAMES[day]}: ${mode === "free" ? "study" : mode === "off" ? "rest" : "not set"}`} onClick={() => setActiveDay(day)} className="!bg-sunk aria-pressed:!bg-primary">
                                <span className="w">{WEEKDAY_SHORT[day]}</span>
                                <span className="d" aria-hidden="true">{mode === "free" ? "●" : mode === "off" ? "–" : "·"}</span>
                                <span className="w text-[11px]" aria-hidden="true">{mode === "free" ? "Study" : mode === "off" ? "Rest" : " "}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="flex flex-col gap-3 rounded-blk bg-sunk p-4">
                    <p className="font-semibold">{WEEKDAY_NAMES[activeDay]}</p>
                    <div role="radiogroup" aria-label={`${WEEKDAY_NAMES[activeDay]}: what happens`} className="seg">
                        {([["unset", "Not set"], ["free", "Study"], ["off", "Rest"]] as const).map(([mode, label]) => (
                            <button
                                key={mode}
                                type="button"
                                role="radio"
                                aria-checked={entry.mode === mode}
                                className="chip"
                                onClick={() => update((d) => { d.days[activeDay].mode = mode; if (mode === "free" && d.days[activeDay].windows.length === 0) d.days[activeDay].windows = [{ start: "17:00", end: "19:00" }]; })}
                            >
                                {entry.mode === mode && <Icon name="check" size={16} />}
                                {label}
                            </button>
                        ))}
                    </div>
                    {entry.mode === "free" && (
                        <div className="flex flex-col gap-2">
                            {entry.windows.map((w, i) => {
                                const errs = errorsAt(fieldErrors, `weeklyAvailability.${idxOf(activeDay)}.windows.${i}`);
                                return (
                                    <div key={i} className="flex flex-wrap items-center gap-2">
                                        <input aria-label={`${WEEKDAY_NAMES[activeDay]}, from`} aria-invalid={errs.length > 0} type="time" value={w.start} onChange={(e) => update((d) => void (d.days[activeDay].windows[i]!.start = e.target.value))} className={`${INPUT} !w-auto num`} />
                                        <span aria-hidden="true">–</span>
                                        <input aria-label={`${WEEKDAY_NAMES[activeDay]}, until`} aria-invalid={errs.length > 0} type="time" value={w.end} onChange={(e) => update((d) => void (d.days[activeDay].windows[i]!.end = e.target.value))} className={`${INPUT} !w-auto num`} />
                                        <Button look="quiet" aria-label={`Remove time ${i + 1} of ${WEEKDAY_NAMES[activeDay]}`} onClick={() => update((d) => void d.days[activeDay].windows.splice(i, 1))}>
                                            Remove
                                        </Button>
                                        {errs.length > 0 && <span className="text-[13px] font-semibold text-bad">{errs.join(" ")}</span>}
                                    </div>
                                );
                            })}
                            {entry.windows.length < LIMITS.windowsPerDay && (
                                <Button look="quiet" className="self-start" onClick={() => update((d) => void d.days[activeDay].windows.push({ start: "20:00", end: "21:00" }))}>
                                    + Add a time
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </fieldset>

            <fieldset className="panel flex flex-col gap-4">
                <legend className="mb-3 text-xl font-semibold">When you are busy</legend>
                <p className="text-[13px] text-muted">Work, school, sleep, commuting. Sessions are never placed over them. Sleep from 23:00 to 07:00 is assumed unless you add your own.</p>
                {form.commitments.map((c: CommitmentDraft, i) => {
                    const errs = errorsAt(fieldErrors, `commitments.${i}`);
                    return (
                        <div key={i} className="flex flex-col gap-3 rounded-blk bg-sunk p-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <Field label="Name" errors={errorsAt(fieldErrors, `commitments.${i}.label`)}>
                                    {(props) => <input {...props} type="text" value={c.label} maxLength={60} onChange={(e) => update((d) => void (d.commitments[i]!.label = e.target.value))} className={INPUT} />}
                                </Field>
                                <Field label="Kind">{(props) => <Select {...props} value={c.kind} options={COMMITMENT_KINDS} onChange={(v) => update((d) => void (d.commitments[i]!.kind = v))} />}</Field>
                                <Field label="From" errors={errorsAt(fieldErrors, `commitments.${i}.start`)}>
                                    {(props) => <input {...props} type="time" value={c.start} onChange={(e) => update((d) => void (d.commitments[i]!.start = e.target.value))} className={`${INPUT} num`} />}
                                </Field>
                                <Field label="Until" hint="May pass midnight." errors={errorsAt(fieldErrors, `commitments.${i}.end`)}>
                                    {(props) => <input {...props} type="time" value={c.end} onChange={(e) => update((d) => void (d.commitments[i]!.end = e.target.value))} className={`${INPUT} num`} />}
                                </Field>
                            </div>
                            <div role="group" aria-label="Days" className="seg">
                                {WEEKDAYS.map((day) => (
                                    <button
                                        key={day}
                                        type="button"
                                        aria-pressed={c.days.includes(day)}
                                        aria-label={WEEKDAY_NAMES[day]}
                                        onClick={() => update((d) => { const list = d.commitments[i]!.days; const at = list.indexOf(day); if (at === -1) list.push(day); else list.splice(at, 1); })}
                                        className="chip !min-w-11 !px-3"
                                    >
                                        {c.days.includes(day) && <Icon name="check" size={14} />}
                                        {WEEKDAY_SHORT[day]}
                                    </button>
                                ))}
                                <span className="self-center text-[13px] text-muted">{c.days.length === 0 ? "every day" : ""}</span>
                            </div>
                            {errs.length > 0 && <p className="text-[13px] font-semibold text-bad">{errs.join(" ")}</p>}
                            <Button look="danger" className="self-start" onClick={() => update((d) => void d.commitments.splice(i, 1))}>
                                Remove
                            </Button>
                        </div>
                    );
                })}
                {form.commitments.length < LIMITS.commitments && (
                    <Button className="self-start" onClick={() => update((d) => void d.commitments.push({ label: "", kind: "work", days: [], start: "09:00", end: "17:00" }))}>
                        + Add something
                    </Button>
                )}
            </fieldset>

            <fieldset className="panel flex flex-col gap-4">
                <legend className="mb-3 text-xl font-semibold">Days without study</legend>
                <p className="text-[13px] text-muted">Another exam, a trip, a holiday.</p>
                {form.unavailableDates.length > 0 && (
                    <div className="seg">
                        {form.unavailableDates.map((date, i) => (
                            <span key={date} className="inline-flex items-center gap-1 rounded-md bg-sunk py-1 pl-4 pr-1 text-sm">
                                <span className="num">{date}</span>
                                <button type="button" aria-label={`Remove ${date}`} onClick={() => update((d) => void d.unavailableDates.splice(i, 1))} className="grid size-11 place-items-center rounded-md hover:bg-line">
                                    <Icon name="x" size={16} />
                                </button>
                            </span>
                        ))}
                    </div>
                )}
                <div className="flex flex-wrap gap-2">
                    <input aria-label="New date without study" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} className={`${INPUT} !w-auto`} />
                    <Button disabled={!newDate} onClick={() => { update((d) => { if (!d.unavailableDates.includes(newDate)) d.unavailableDates.push(newDate); }); setNewDate(""); }}>
                        Add
                    </Button>
                </div>
            </fieldset>

            <fieldset className="panel flex flex-col gap-4">
                <legend className="mb-3 text-xl font-semibold">Energy</legend>
                {(["morning", "afternoon", "evening"] as const).map((part) => (
                    <div key={part} className="flex flex-col gap-1.5">
                        <p className="text-sm font-semibold">{{ morning: "In the morning", afternoon: "In the afternoon", evening: "In the evening" }[part]}</p>
                        <Choice label={{ morning: "In the morning", afternoon: "In the afternoon", evening: "In the evening" }[part]} value={form.energy[part] ?? ""} options={ENERGY} onChange={(v) => update((d) => void (d.energy[part] = v === "" ? null : v))} />
                    </div>
                ))}
            </fieldset>

            <div className="panel sticky bottom-28 z-10 shadow-[0_6px_20px_rgba(30,30,25,0.14)] md:bottom-4">
                {creating ? (
                    <div role="status" className="flex flex-col gap-2">
                        <p className="text-muted">Building your schedule… this usually takes under a minute.</p>
                        <Button className="self-start" onClick={() => create.cancel()}>
                            Stop
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        <Button type="submit" look="primary">
                            Create the schedule
                        </Button>
                        <Button look="quiet" onClick={() => { create.reset(); setStep("describe"); }}>
                            Back to the description
                        </Button>
                    </div>
                )}
            </div>
        </form>
    );
}
