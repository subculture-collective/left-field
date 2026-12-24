"use client";

import { contactsPerDay, daysToFinish, effectiveSampleSize, leadMargin, marginOfError, minimumDetectableDifference, recordsToContact, sampleSizeForMargin, subgroupMargin } from "@/lib/polling/stats";

import { count, num } from "./download";
import type { PlannerSettings } from "./model";
import { Field, Missing, Results, Table, show } from "./parts";

export interface SubgroupShares {
  readonly label: string;
  /** `share` is a percentage, 0 to 100. */
  readonly rows: readonly { readonly label: string; readonly share: number }[];
}

export const MARGIN_CAVEAT = "This is the margin for a random sample of this size. If people chose to take part, or most of the people contacted did not respond, the sample has no true margin of error, and this figure is a best case for comparison, not a measurement.";

export function PlannerPanel({ settings, onChange, adults, subgroups, kish }: { settings: PlannerSettings; onChange: (patch: Partial<PlannerSettings>) => void; adults: number | null; subgroups: readonly SubgroupShares[]; kish: { n: number; deff: number } | null }) {
  const confidence = num(settings.confidence) / 100, p = num(settings.share) / 100, deff = num(settings.deff);
  const n = num(settings.completes), population = settings.population.trim() === "" ? null : num(settings.population);
  const validShape = confidence > 0 && confidence < 1 && p >= 0 && p <= 1 && deff >= 1;
  const margin = validShape && n > 0 ? marginOfError({ n, p, deff, population, confidence }) * 100 : NaN;
  const marginPlain = validShape && n > 0 ? marginOfError({ n, p, deff: 1, confidence }) * 100 : NaN;
  const targetMargin = num(settings.marginTarget) / 100;
  const needed = validShape && targetMargin > 0 ? sampleSizeForMargin({ margin: targetMargin, p, deff, population, confidence }) : NaN;
  const p1 = num(settings.lead1) / 100, p2 = num(settings.lead2) / 100;
  const lead = validShape && n > 0 && p1 >= 0 && p2 >= 0 && p1 + p2 <= 1 ? leadMargin({ n, p1, p2, deff, population, confidence }) : null;
  const waveN = n;
  const wave = validShape ? minimumDetectableDifference({ n1: waveN, n2: waveN, p, deff }) * 100 : NaN;
  const halves = validShape ? minimumDetectableDifference({ n1: n / 2, n2: n / 2, p, deff }) * 100 : NaN;
  const rate = num(settings.responseRate) / 100, eligible = num(settings.eligible) / 100;
  const contacts = n > 0 && rate > 0 ? recordsToContact({ completes: n, responseRate: rate, eligibleRate: eligible > 0 ? eligible : 1 }) : NaN;
  const days = num(settings.days), perDay = num(settings.perDay), cost = num(settings.cost);
  const set = (key: keyof PlannerSettings) => (value: string) => onChange({ [key]: value });

  return (
    <div className="poll-panel">
      <div className="disclosure poll-honest"><strong>Read this before using a margin.</strong> {MARGIN_CAVEAT}</div>

      <section aria-labelledby="poll-plan-assumptions">
        <h2 id="poll-plan-assumptions">Assumptions</h2>
        <p className="muted">Every value is a starting point you can change. The reason for each is under its box.</p>
        <div className="poll-grid">
          <Field label="Confidence" unit="%" value={settings.confidence} onChange={set("confidence")} reason="95% is the usual convention. A higher level gives a wider margin." />
          <Field label="Share answering one way" unit="%" value={settings.share} onChange={set("share")} reason="50% gives the widest margin for any share, so it is the safe choice when planning." />
          <Field label="Design effect" value={settings.deff} onChange={set("deff")} reason={kish ? `How much weighting widens the margin. Your loaded file has a Kish design effect of ${kish.deff.toFixed(2)} from its weights.` : "How much weighting widens the margin: at 1.5, 600 interviews tell you as much as 400 from a perfect random sample. 1.0 means no weighting. Replace this guess with the figure from step 3 once you have answers."} />
          <Field label="Completed interviews" value={settings.completes} onChange={set("completes")} inputMode="numeric" reason="A placeholder. Work from the margin you need in the card below." />
          <Field label="Adults in the area" value={settings.population} onChange={set("population")} inputMode="numeric" placeholder={adults ? count(adults) : "Leave blank if unknown"} reason={adults ? `The Census estimate for the selected area is ${count(adults)} adults. Type it here to use it. It matters only when the sample is a large share of a small population.` : "Leave blank when unknown. It matters only when the sample is a large share of a small population."} />
        </div>
      </section>

      <Results label="Margin of error">
        <h2>Margin for these assumptions</h2>
        <Table caption="Margin for a random sample of this size" head={["Measure", "Value", "How it is worked out"]}>
          <tr><th scope="row">Completed interviews</th><td>{Number.isFinite(n) && n > 0 ? count(n) : <Missing>enter a number above zero</Missing>}</td><td>Your input.</td></tr>
          <tr><th scope="row">Effective sample size</th><td>{validShape && n > 0 ? count(effectiveSampleSize(n, deff)) : <Missing>needs a valid design effect</Missing>}</td><td>Completes divided by the design effect.</td></tr>
          <tr><th scope="row">Margin on one share (±)</th><td>{show(margin, 1, " points")}</td><td>z × √(design effect × p(1−p) / n){population ? ", times the finite population correction" : ""}.</td></tr>
          {population && Number.isFinite(marginPlain) ? <tr><th scope="row">Same, ignoring the design effect</th><td>{show(marginPlain, 1, " points")}</td><td>For comparison with a margin quoted without weighting.</td></tr> : null}
        </Table>
        <p className="muted">{MARGIN_CAVEAT}</p>
      </Results>

      <Results label="Completes needed">
        <h2>Completes for the margin you want</h2>
        <div className="poll-grid"><Field label="Margin wanted" unit="points" value={settings.marginTarget} onChange={set("marginTarget")} reason="4 points is a common aim for a district poll. Smaller margins need many more interviews." /></div>
        <p>{Number.isFinite(needed) ? <>About <strong>{count(needed)}</strong> completed interviews, with the confidence, share and design effect above. With a design effect of 1 it would be {count(sampleSizeForMargin({ margin: targetMargin, p, deff: 1, population, confidence }))}.</> : <Missing>enter a margin above zero</Missing>}</p>
      </Results>

      <Results label="Margin on a lead">
        <h2>Margin on a lead between two candidates</h2>
        <p className="muted">The two shares come from the same people, so the gap between them is less certain than either share alone: its variance is (p₁ + p₂ − (p₁ − p₂)²) / n.</p>
        <div className="poll-grid">
          <Field label="First candidate" unit="%" value={settings.lead1} onChange={set("lead1")} reason="An example split. Use your own expected figures." />
          <Field label="Second candidate" unit="%" value={settings.lead2} onChange={set("lead2")} reason="An example split. The two must not add to more than 100." />
        </div>
        {lead ? (
          <Table caption="Margin on the gap" head={["Gap", "Margin on the gap (±)", "Reading"]}>
            <tr><td>{(lead.lead * 100).toFixed(1)} points</td><td>{(lead.margin * 100).toFixed(1)} points</td><td>{Math.abs(lead.lead) < lead.margin ? "The gap is smaller than its margin: a random sample of this size could not tell these two apart." : "The gap is larger than its margin."}</td></tr>
          </Table>
        ) : <p><Missing>enter two shares that add to 100 or less, and a sample size</Missing></p>}
      </Results>

      <Results label="Subgroup margins">
        <h2>Subgroups</h2>
        <p className="muted">If the sample matches the targets, each group makes up its target share of the interviews and has its own, wider margin. Groups come from the targets on the Weighting step.</p>
        {subgroups.length === 0 ? <p><Missing>no targets are set yet, so there are no subgroup shares</Missing></p> : (
          <Table caption="Margin inside each group" head={["Group", "Share of sample", "Interviews", "Margin (±)"]}>
            {subgroups.flatMap((group) => group.rows.map((row) => {
              const result = validShape && n > 0 ? subgroupMargin({ n, share: row.share / 100, p, deff, confidence }) : null;
              return <tr key={`${group.label}-${row.label}`}><th scope="row">{group.label}: {row.label}</th><td>{row.share.toFixed(1)}%</td><td>{result ? count(result.n) : <Missing>—</Missing>}</td><td>{result ? `${(result.margin * 100).toFixed(1)} points` : <Missing>—</Missing>}</td></tr>;
            }))}
          </Table>
        )}
      </Results>

      <Results label="Smallest detectable difference">
        <h2>Smallest difference you can detect</h2>
        <p className="muted">The smallest gap in a share that a test at 5% (two-sided) would catch 80% of the time, for two independent samples. 80% power and a 5% test are the usual conventions.</p>
        <Table caption="Smallest detectable difference" head={["Comparison", "Interviews in each", "Smallest difference"]}>
          <tr><th scope="row">Two waves of this size</th><td>{Number.isFinite(waveN) && waveN > 0 ? count(waveN) : <Missing>—</Missing>}</td><td>{show(wave, 1, " points")}</td></tr>
          <tr><th scope="row">Two random halves of one sample (a split-sample message test)</th><td>{Number.isFinite(n) && n > 0 ? count(n / 2) : <Missing>—</Missing>}</td><td>{show(halves, 1, " points")}</td></tr>
        </Table>
      </Results>

      <Results label="Contact plan">
        <h2>Records to contact</h2>
        <div className="poll-grid">
          <Field label="Response rate" unit="%" value={settings.responseRate} onChange={set("responseRate")} reason="A placeholder for a cold contact list. Use your own pilot or past rate; rates differ widely by mode and list." />
          <Field label="Eligible records" unit="%" value={settings.eligible} onChange={set("eligible")} reason="A placeholder for the share of records that reach someone who lives in the area. Lists go stale." />
          <Field label="Days in the field" value={settings.days} onChange={set("days")} inputMode="numeric" reason="A placeholder. Set it to the days you have." />
          <Field label="Contacts you can make per day" value={settings.perDay} onChange={set("perDay")} inputMode="numeric" reason="Optional. Leave blank to see only the daily pace needed." />
          <Field label="Cost per contact (optional)" value={settings.cost} onChange={set("cost")} reason="Optional and blank. Enter your own figure to see the total; nothing is assumed." />
        </div>
        <Table caption="What the contact plan needs" head={["Measure", "Value"]}>
          <tr><th scope="row">Records to contact</th><td>{Number.isFinite(contacts) ? count(contacts) : <Missing>needs completes and a response rate above zero</Missing>}</td></tr>
          <tr><th scope="row">Contacts per day to finish in {Number.isFinite(days) && days > 0 ? `${count(days)} days` : "your days"}</th><td>{Number.isFinite(contacts) && days > 0 ? count(contactsPerDay(contacts, days)) : <Missing>needs days in the field</Missing>}</td></tr>
          <tr><th scope="row">Days needed at your daily pace</th><td>{Number.isFinite(contacts) && perDay > 0 ? count(daysToFinish(contacts, perDay)) : <Missing>enter a daily pace to see this</Missing>}</td></tr>
          <tr><th scope="row">Total at your cost per contact</th><td>{Number.isFinite(contacts) && cost >= 0 && settings.cost.trim() !== "" ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(contacts * cost) : <Missing>enter your own cost per contact to see this</Missing>}</td></tr>
        </Table>
      </Results>
    </div>
  );
}
