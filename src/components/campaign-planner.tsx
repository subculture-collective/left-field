"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { PrintButton, WordButton } from "@/components/word-button";
import type { PetitionGoal } from "@/lib/ballot-access";
import { BASE_STEPS, candidateCounts, defaultCandidates, defaultsFor, FIELD_RULES, PLAN_FIELDS, planFor, planGrid, planNumber, planWarnings, sharedWords, targetShare, type Evidence, type PlanField, type PlanOverrides, type PlanSeat, type PlanValues, type Race, type TargetShare } from "@/lib/campaign-math";
import { costOf, type VotePrice } from "@/lib/vote-price";

const count = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
const money = (value: number): string => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
/** Fields whose starting value depends on which election is planned. */
const RACE_FIELDS: readonly PlanField[] = ["turnout", "share", "base", "households"];

interface FieldProps { readonly field: PlanField; readonly values: PlanValues; readonly overrides: PlanOverrides; readonly set: (field: PlanField, value: number | undefined) => void; readonly note?: string }
function Field({ field, values, overrides, set, note }: FieldProps) {
  const rule = FIELD_RULES[field], [draft, setDraft] = useState<string | null>(null), changed = overrides[field] !== undefined, help = note ?? rule.help;
  return (
    <div className="plan-field">
      <label htmlFor={`plan-${field}`}>{rule.label}</label>
      <span className="plan-input">
        {rule.unit === "$" && <i aria-hidden="true">$</i>}
        <input id={`plan-${field}`} name={field} inputMode="decimal" autoComplete="off" value={draft ?? count(values[field])} aria-describedby={help ? `plan-${field}-help` : undefined}
          onFocus={(event) => { setDraft(event.currentTarget.value); event.currentTarget.select(); }} onBlur={() => setDraft(null)}
          onChange={(event) => { setDraft(event.target.value); set(field, planNumber(field, event.target.value)); }} />
        {rule.unit === "%" && <i aria-hidden="true">%</i>}
        {changed && <button type="button" onClick={() => { setDraft(null); set(field, undefined); }}>Undo<span className="sr-only"> the change to {rule.label.toLowerCase()}</span></button>}
      </span>
      {help && <small id={`plan-${field}-help`}>{help}</small>}
    </div>
  );
}

function EvidencePicker({ evidence, value, pick }: { evidence: readonly Evidence[]; value: number; pick: (value: number) => void }) {
  return (
    <ul className="plan-evidence">
      {evidence.map((row) => <li key={row.label}><button type="button" aria-pressed={row.value === value} onClick={() => pick(row.value)}>{row.label}</button><small>{row.source}</small></li>)}
    </ul>
  );
}

interface Props { readonly costs?: Readonly<{ words: string; link: string; href: string; price?: VotePrice | null }> | null; readonly ballot?: Readonly<{ words: string; from: string; goal: PetitionGoal | null; href: string }> | null; readonly seat: PlanSeat | null; readonly targets: readonly TargetShare[]; readonly initial: Readonly<{ race: Race; candidates: number; overrides: PlanOverrides }> }

export function CampaignPlanner({ seat, ballot, costs, targets, initial }: Props) {
  const [race, setRace] = useState<Race>(initial.race), [candidates, setCandidates] = useState(initial.candidates), [overrides, setOverrides] = useState<PlanOverrides>(initial.overrides), first = useRef(true);
  const defaults = useMemo(() => defaultsFor(race, candidates, targets, seat, overrides.turnout), [race, candidates, targets, seat, overrides.turnout]);
  const values: PlanValues = { ...defaults, ...overrides }, plan = planFor(values), warnings = planWarnings(values, plan), target = targetShare(race, candidates, targets, seat), evidence = seat?.turnout[race] ?? [], shared = seat?.shared.find((row) => row.race === race), statewide = seat?.office === "U.S. Senate" || seat?.office === "Governor";
  const drop = (fields: readonly PlanField[], from: PlanOverrides): PlanOverrides => Object.fromEntries(Object.entries(from).filter(([field]) => !fields.includes(field as PlanField)));
  const set = (field: PlanField, value: number | undefined): void => setOverrides((current) => value === undefined ? drop([field], current) : { ...current, [field]: value });
  const field = (name: PlanField, note?: string) => <Field key={name} field={name} values={values} overrides={overrides} set={set} note={note} />;

  // The address keeps every change, so a plan can be bookmarked or sent.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const search = new URLSearchParams();
    if (seat) search.set("seat", seat.id);
    if (race !== (seat?.race ?? "primary")) search.set("race", race);
    if (candidates !== defaultCandidates(seat)) search.set("candidates", String(candidates));
    for (const name of PLAN_FIELDS) if (overrides[name] !== undefined) search.set(name, String(overrides[name]));
    window.history.replaceState(null, "", search.size > 0 ? `?${search}` : window.location.pathname);
  }, [seat, race, candidates, overrides]);

  const grid = planGrid(values), raceName = seat?.october ? "October election" : race === "general" ? "general election" : (seat?.advance ?? 1) > 1 ? "all-party primary" : "primary";
  return (
    <div className="planner">
      <form className="plan-inputs" onSubmit={(event) => event.preventDefault()}>
        <fieldset>
          <legend>The race</legend>
          {seat?.october ? <p className="seat-note">Louisiana puts every party’s candidates on one October ballot. If nobody passes half, the first two meet in a November runoff.</p> : <div className="plan-choice" role="radiogroup" aria-label="Which election">
            {(["primary", "general"] as const).map((choice) => <label key={choice}><input type="radio" name="race" value={choice} checked={race === choice} onChange={() => { setRace(choice); setOverrides((current) => drop(RACE_FIELDS, current)); }} /> {choice === "primary" ? "Primary" : "General election"}</label>)}
          </div>}
          {field("turnout", evidence.length > 0 ? "Start from a count below, or enter your own." : seat ? "Left Field has no count for this race. This number only fills the space: enter your own." : "This number only fills the space until you start from a seat or enter your own.")}
          {evidence.length > 0 && <EvidencePicker evidence={evidence} value={values.turnout} pick={(value) => set("turnout", value)} />}
          {race === "primary" && <div className="plan-field"><label htmlFor="plan-candidates">Candidates</label><span className="plan-input"><select id="plan-candidates" value={candidates} onChange={(event) => { setCandidates(Number(event.target.value)); setOverrides((current) => drop(["share"], current)); }}>{candidateCounts(seat).map((value) => <option key={value} value={value}>{value === 6 ? "6 or more" : value}</option>)}</select></span></div>}
          {field("share", target.source)}
          {field("base", race === "general" && seat?.generalBase ? `${seat.generalBase.source} Party votes that turn up without your campaign.` : undefined)}
        </fieldset>
        <fieldset>
          <legend>Field work</legend>
          <p className="plan-guess">Starting guesses. Replace them with your own counts after two weekends of canvassing.</p>
          {(["field", "convert", "vote", "weeks", "byDoor", "doors", "doorAnswer", "calls", "callAnswer", "shift"] as const).map((name) => field(name))}
        </fieldset>
        <fieldset>
          <legend>Money</legend>
          <p className="plan-guess">Starting guesses. Ask a local printer and your payroll service for real prices.</p>
          {field("households", "One household for every 1.6 expected voters.")}
          {(["pieces", "pieceCost", "staff", "staffCost", "months", "other", "gift"] as const).map((name) => field(name))}
        </fieldset>
      </form>

      <section className="plan-result" aria-labelledby="plan-title">
        <h2 id="plan-title">What this {raceName} takes</h2>
        <p className="plan-win" aria-live="polite"><strong>{count(plan.votesToWin)}</strong> {(seat?.advance ?? 1) > 1 && race === "primary" ? "votes to go on to the general election" : "votes to win"}</p>
        {seat && !statewide && <p className="plan-split"><a href={`/priorities/${encodeURIComponent(seat.id)}/goals?race=${race}&turnout=${Math.round(values.turnout)}&votes=${plan.votesToWin}`}>Split this goal over the district’s precincts</a></p>}
        <div className="plan-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * plan.baseVotes) / plan.votesToWin)}%` }} /></div>
        <dl>
          <div><dt>Votes you start with</dt><dd>{count(plan.baseVotes)}</dd></div>
          <div className="plan-key"><dt>Votes to find</dt><dd>{count(plan.votesToFind)}</dd></div>
          <div><dt>Through conversations</dt><dd>{count(plan.fieldVotes)}</dd></div>
          <div><dt>Mail, ads, press and endorsements</dt><dd>{count(plan.votesToFind - plan.fieldVotes)}</dd></div>
        </dl>
        <h3>Field work</h3>
        <dl>
          <div><dt>Conversations</dt><dd>{count(plan.conversations)}</dd></div>
          <div><dt>Doors to knock</dt><dd>{count(plan.doorsToKnock)}</dd></div>
          <div><dt>Calls to dial</dt><dd>{count(plan.callsToMake)}</dd></div>
          <div><dt>Volunteer hours</dt><dd>{count(plan.hours)}</dd></div>
          <div className="plan-key"><dt>Shifts a week, for {count(values.weeks)} weeks</dt><dd>{count(plan.shiftsPerWeek)}</dd></div>
        </dl>
        {ballot && race === "primary" && <>
          <h3>Getting on the ballot</h3>
          <p>{ballot.words} <a href={ballot.href}>The rule and its sources</a>.</p>
          {ballot.goal && <dl>
            <div><dt>Signatures to collect, with half again as many as needed</dt><dd>{count(ballot.goal.collect)}</dd></div>
            <div><dt>Hours for that, at ten signatures an hour</dt><dd>{count(ballot.goal.hours)}</dd></div>
          </dl>}
        </>}
        <h3>Money</h3>
        <dl>
          <div><dt>Mail</dt><dd>{money(plan.mailCost)}</dd></div>
          <div><dt>Organizers</dt><dd>{money(plan.staffCost)}</dd></div>
          <div><dt>Everything else</dt><dd>{money(values.other)}</dd></div>
          <div className="plan-key"><dt>To raise</dt><dd>{money(plan.total)}</dd></div>
          <div><dt>Donations of {money(values.gift)}</dt><dd>{count(plan.donations)}</dd></div>
        </dl>
        {costs?.price && race === "primary" && <p className="plan-price">At the {money(costs.price.low)} to {money(costs.price.high)} a vote that the middle half of {costs.price.who} paid, {count(plan.votesToWin)} votes cost <strong>{costOf(plan.votesToWin, costs.price).map(money).join(" to ")}</strong>. {plan.total < costOf(plan.votesToWin, costs.price)[0] ? "This plan raises less than that, so check what it leaves out." : "Outside groups spend on top of that."}</p>}
        {costs && race === "primary" && <p className="seat-note">{costs.words} <a href={costs.href}>{costs.link}</a>.</p>}
        {warnings.map((warning) => <p key={warning} className="plan-warning">{warning}</p>)}
        {shared && <p className="plan-warning">{sharedWords(shared)} Set the share to aim for with that in mind: half of the votes is more than anyone needs.</p>}
        {statewide && <p className="plan-warning">A statewide race is won mostly on air and in the press. Read the field numbers as a check on scale, not as a plan.</p>}
        <p className="plan-actions"><PrintButton className="button">Print this plan</PrintButton> <WordButton className="button" fileName={`campaign-plan${seat ? `-${seat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : ""}`} title={seat ? `Campaign plan: ${seat.label}` : "Campaign plan"} footer={seat ? `Campaign plan: ${seat.label}` : "Campaign plan"} />{Object.keys(overrides).length > 0 && <button type="button" className="plan-reset" onClick={() => setOverrides({})}>Undo all changes</button>}</p>
      </section>

      <section className="plan-grid" aria-labelledby="plan-grid-title">
        <h2 id="plan-grid-title">If you are wrong about turnout or support</h2>
        <p>These two numbers are the hardest to know and move the plan most. Each box shows the votes to find and the shifts a week.</p>
        <div className="table-wrap" tabIndex={0} role="region" aria-label="The plan at other levels of turnout and support">
          <table>
            <thead><tr><th scope="col">Votes cast</th>{BASE_STEPS.map((step, index) => <th key={step} scope="col">Start with {count(grid[1]!.cells[index]!.base)}%</th>)}</tr></thead>
            <tbody>{grid.map(({ turnout, cells }, row) => <tr key={turnout}><th scope="row">{count(turnout)}<small>{row === 0 ? "25% fewer" : row === 2 ? "25% more" : "As planned"}</small></th>{cells.map((cell, index) => <td key={BASE_STEPS[index]} className={row === 1 && index === 1 ? "plan-now" : undefined}><strong>{count(cell.plan.votesToFind)}</strong><small>{count(cell.plan.shiftsPerWeek)} {cell.plan.shiftsPerWeek === 1 ? "shift" : "shifts"} a week</small></td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
