"use client";

import { useId, useState } from "react";

import { mergeCandidates } from "@/lib/polling/analysis";
import { ageBandFor, distinctValues, LEAVE_OUT, looksLikeYears } from "@/lib/polling/mapping";
import { DIMENSION_META, DIMENSION_ORDER, type DimensionId } from "@/lib/polling/targets";

import { Check, Field, Missing, Table, TextArea } from "./parts";
import { WeightingResults } from "./WeightingResults";
import type { Weighting } from "./useWeighting";

export const TARGET_STATEMENT = "These targets describe adult residents of the area in the Census Bureau's American Community Survey, 2020–2024 five-year estimates. They are not counts of registered or likely voters, and no voter file is used. Race and ethnicity counts cover all residents of every age, so they only approximate the adult mix. Every percentage can be edited.";

function Loader({ w }: { w: Weighting }) {
  const [pasted, setPasted] = useState("");
  const fileId = useId();
  return (
    <section aria-labelledby="poll-w-load">
      <h2 id="poll-w-load">1. Load your responses</h2>
      <p className="poll-honest">Your file is read in this browser tab. Nothing is uploaded, and the rows are not saved: close or reload the page and they are gone.</p>
      {w.table ? (
        <div>
          <p role="status">Loaded {w.fileName || "pasted text"}: {w.table.rows.length.toLocaleString("en-US")} respondents, {w.table.headers.length} columns{w.table.shortRows + w.table.longRows > 0 ? `. ${w.table.shortRows + w.table.longRows} rows had a different number of cells than the header; short rows were padded with blanks and extra cells were dropped.` : "."}</p>
          <div className="poll-actions"><button type="button" className="poll-button poll-button-quiet" onClick={w.clear}>Remove the file from this page</button></div>
        </div>
      ) : (
        <div>
          <div className="poll-field">
            <label htmlFor={fileId}>CSV file (first line is the column names)</label>
            <input id={fileId} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" onChange={(event) => { const file = event.target.files?.[0]; if (file) void w.loadFile(file); event.target.value = ""; }} />
          </div>
          <TextArea label="Or paste the CSV text here" rows={5} value={pasted} onChange={setPasted} hint="Commas, tabs and semicolons all work." />
          <div className="poll-actions"><button type="button" className="poll-button" disabled={pasted.trim() === ""} onClick={() => { w.loadText(pasted, ""); setPasted(""); }}>Use pasted text</button></div>
        </div>
      )}
      {w.loadError ? <p role="alert" className="poll-error">{w.loadError}</p> : null}
    </section>
  );
}

function Targets({ w }: { w: Weighting }) {
  return (
    <section aria-labelledby="poll-w-targets">
      <h2 id="poll-w-targets">2. Targets</h2>
      <p className="poll-honest">{TARGET_STATEMENT}</p>
      <div className="poll-field">
        <label htmlFor="poll-source">Where the targets come from</label>
        <select id="poll-source" value={w.sourceKey} onChange={(event) => w.setSource(event.target.value)}>
          <option value="manual">I will type my own targets</option>
          {w.sources.map((source) => <option key={source.key} value={source.key}>{source.label} (Census)</option>)}
        </select>
      </div>
      {w.targetSet ? (
        <p className="muted">
          {w.targetSet.adults === null ? <Missing>Adult population not published for this area.</Missing> : `${w.targetSet.adults.toLocaleString("en-US")} adults.`}
          {w.targetSet.citizenSharePercent === null ? null : ` About ${w.targetSet.citizenSharePercent.toFixed(1)}% of adults are citizens; the Census does not give the other targets for citizens only, so citizenship is not weighted.`}
          {w.targetSet.redrawn ? " This district's lines were redrawn after the Census data were collected, so these figures describe the old lines." : ""}
        </p>
      ) : null}
      <div className="poll-grid">
        {DIMENSION_ORDER.map((id) => {
          const meta = DIMENSION_META[id];
          const reason = w.targetSet?.dimensions.find((dimension) => dimension.id === id)?.unavailable ?? null;
          const total = meta.categories.reduce((sum, category) => sum + (Number(w.targetText(id, category.id)) || 0), 0);
          return (
            <fieldset key={id} className="poll-fieldset">
              <legend>{meta.label}</legend>
              <p className="poll-reason">{meta.universe}</p>
              {reason ? <p className="poll-reason"><Missing>{reason}</Missing></p> : null}
              {meta.categories.map((category) => <Field key={category.id} label={category.label} unit="%" value={w.targetText(id, category.id)} onChange={(value) => w.setTarget(id, category.id, value)} />)}
              <p className="poll-reason" role="status">Total {total.toFixed(1)}%. {Math.abs(total - 100) > 0.5 && total > 0 ? "They are rescaled to 100% before weighting." : ""}</p>
              {w.edited(id) ? <button type="button" className="poll-button poll-button-quiet" onClick={() => w.resetTargets(id)}>Reset {meta.label.toLowerCase()} to the source</button> : null}
            </fieldset>
          );
        })}
      </div>
    </section>
  );
}

function Mapper({ w, id }: { w: Weighting; id: DimensionId }) {
  const meta = DIMENSION_META[id], state = w.dimensions[id];
  const table = w.table!;
  const column = state.column === null ? -1 : table.headers.indexOf(state.column);
  const values = column >= 0 ? distinctValues(table, column) : [];
  const years = column >= 0 && id === "age" && looksLikeYears(values);
  const setup = w.setups.find((candidate) => candidate.id === id)!;
  const report = w.analysis?.reports.find((candidate) => candidate.id === id);
  return (
    <fieldset className="poll-fieldset">
      <legend>{meta.label}</legend>
      <Check label={`Weight on ${meta.label.toLowerCase()}`} checked={state.enabled} onChange={(on) => w.setEnabled(id, on)} />
      <div className="poll-field">
        <label htmlFor={`poll-col-${id}`}>Column</label>
        <select id={`poll-col-${id}`} value={state.column ?? ""} onChange={(event) => w.setColumn(id, event.target.value === "" ? null : event.target.value)}>
          <option value="">None</option>
          {table.headers.map((header) => <option key={header} value={header}>{header}</option>)}
        </select>
      </div>
      {state.enabled && column >= 0 ? (
        values.length > 100 ? <p className="poll-error">This column has more than 100 different values, so it is probably not a category column. Choose another.</p> : (
          <>
            {years ? <p className="poll-reason">These look like ages in years. They were sorted into the four bands: {values.map((value) => `${value.label} → ${ageBandFor(Number(value.label)) ?? "left out"}`).slice(0, 6).join(", ")}{values.length > 6 ? ", …" : ""}. Change any below.</p> : null}
            <Table caption={`${meta.label}: what each value in your file means`} head={["Value in file", "Respondents", "Counts as"]}>
              {values.map((value) => (
                <tr key={value.key}>
                  <td>{value.label}</td>
                  <td>{value.count}</td>
                  <td>
                    <label className="poll-inline-label" htmlFor={`poll-map-${id}-${value.key}`}><span className="poll-visually-hidden">Counts as, for {value.label}</span></label>
                    <select id={`poll-map-${id}-${value.key}`} value={state.mapping[value.key] ?? LEAVE_OUT} onChange={(event) => w.setMapping(id, value.key, event.target.value)}>
                      <option value={LEAVE_OUT}>Leave out (do not weight this respondent on {meta.label.toLowerCase()})</option>
                      {meta.categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
            </Table>
          </>
        )
      ) : null}
      {report && report.status === "used" ? <p className="poll-reason" role="status">{report.answered} respondents have a usable answer. {report.blank} blank and {report.leftOut} left out: these are kept and not adjusted on {meta.label.toLowerCase()}.</p> : null}
      {report && report.status === "skipped" && state.enabled ? <p className="poll-reason">{report.reason}</p> : null}
      {report && (report.status === "blocked" || report.emptyCategories.length > 0) ? (
        <div className="poll-blocked" role="alert">
          <p>{report.reason}</p>
          {[...new Set([...report.emptyCategories, ...report.categories.flatMap((category, position) => (category.target === null ? [position] : []))])].map((position) => {
            const empty = report.categories[position]!;
            const options = mergeCandidates(id, report.categories.length, position);
            return options.length === 0 ? <p key={empty.id} className="poll-reason">Fewer than three categories are left, so none can be merged. Collect more interviews or turn this dimension off.</p> : (
              <div key={empty.id} className="poll-actions">
                {options.map((target) => {
                  const into = report.categories[target]!;
                  return <button key={into.id} type="button" className="poll-button" onClick={() => w.merge(id, empty.id, into.id)}>Merge “{empty.label}” into “{into.label}”</button>;
                })}
              </div>
            );
          })}
        </div>
      ) : null}
      {Object.keys(setup.merges).length > 0 ? (
        <div className="poll-actions">
          {Object.entries(setup.merges).map(([from, into]) => {
            const label = (categoryId: string) => meta.categories.find((category) => category.id === categoryId)?.label ?? categoryId;
            return <button key={from} type="button" className="poll-button poll-button-quiet" onClick={() => w.unmerge(id, from)}>Undo merge of “{label(from)}” into “{label(into)}”</button>;
          })}
        </div>
      ) : null}
    </fieldset>
  );
}

export function WeightingPanel({ w, trimOn, trimCap, onTrim }: { w: Weighting; trimOn: boolean; trimCap: string; onTrim: (patch: { trimOn?: boolean; trimCap?: string }) => void }) {
  return (
    <div className="poll-panel">
      <Loader w={w} />
      <Targets w={w} />
      {w.table ? (
        <>
          <section aria-labelledby="poll-w-map">
            <h2 id="poll-w-map">3. Match your columns to the targets</h2>
            <p className="muted">Choose the column for each trait and say what each value means. A respondent with a blank or left-out value stays in the data and is not adjusted on that trait.</p>
            {DIMENSION_ORDER.map((id) => <Mapper key={id} w={w} id={id} />)}
          </section>
          <section aria-labelledby="poll-w-trim">
            <h2 id="poll-w-trim">4. Trimming</h2>
            <p className="muted">A very large weight lets a few people count for many. Trimming holds each weight at a multiple of the median weight, then rakes again. It lowers the margin and can leave the sample slightly off target.</p>
            <Check label="Trim large weights" checked={trimOn} onChange={(on) => onTrim({ trimOn: on })} />
            {trimOn ? <Field label="Cap, as a multiple of the median weight" value={trimCap} onChange={(value) => onTrim({ trimCap: value })} reason="Starting value 5: a common convention, not a rule. A lower cap trims more." /> : null}
          </section>
          <WeightingResults w={w} />
        </>
      ) : null}
    </div>
  );
}
