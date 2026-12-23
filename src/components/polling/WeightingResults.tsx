"use client";

import { useMemo } from "react";

import { crosstab, crosstabCsv, MIN_COLUMN_BASE, topline, toplinesCsv, toplinesMarkdown, weightedCsv } from "@/lib/polling/weighting";

import { MARGIN_CAVEAT } from "./PlannerPanel";
import { pct } from "./download";
import { Check, ExportButtons, Missing, Results, Table } from "./parts";
import type { Weighting } from "./useWeighting";

export function WeightingResults({ w }: { w: Weighting }) {
  const table = w.table!, analysis = w.analysis!;
  const usable = analysis.kind === "weighted" || analysis.kind === "unweighted" ? analysis : null;
  const weights = usable?.weights;

  const columnValues = (name: string): string[] => { const at = table.headers.indexOf(name); return table.rows.map((row) => row[at] ?? ""); };
  const toplines = useMemo(() => (weights ? w.questions.map((name) => topline(name, columnValues(name), weights)) : []), [weights, w.questions, table]); // eslint-disable-line react-hooks/exhaustive-deps
  const banner = w.banner;
  const crosstabs = useMemo(() => {
    if (!weights || banner === "") return [];
    const bannerValues = columnValues(banner);
    return w.questions.filter((name) => name !== banner).map((name) => crosstab(name, banner, columnValues(name), bannerValues, weights));
  }, [weights, w.questions, banner, table]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-labelledby="poll-w-results">
      <h2 id="poll-w-results">5. Results</h2>
      <Results label="Weighting result">
        {analysis.kind === "blocked" ? (
          <div className="poll-blocked">
            <p><strong>No weights were made.</strong> Fix the points below, then this updates by itself.</p>
            <ul>{analysis.problems.map((problem) => <li key={problem.message}>{problem.message}</li>)}</ul>
          </div>
        ) : analysis.kind === "unweighted" ? (
          <p>No trait is set up for weighting yet, so every respondent counts once and everything below is unweighted.</p>
        ) : (
          <>
            <p>
              Raking {analysis.rake!.converged ? <>converged in {analysis.rake!.iterations} rounds. The largest gap between a weighted share and its target is {(analysis.rake!.maxGap * 100).toFixed(3)} points.</> : <strong>did not converge after {analysis.rake!.iterations} rounds: the largest gap left is {(analysis.rake!.maxGap * 100).toFixed(2)} points. Treat the weights with care, or merge sparse categories.</strong>}
              {analysis.rake!.trim ? <> Trimming held {analysis.rake!.trim.capped} weight{analysis.rake!.trim.capped === 1 ? "" : "s"} at {analysis.rake!.trim.capMultiple}× the median{analysis.rake!.trim.settled ? "." : <strong>, and some weights were still over the cap after {analysis.rake!.trim.rounds} rounds, so the cap was applied last and the targets are matched slightly less closely.</strong>}</> : null}
            </p>
            <Table caption="Respondents, effective sample size and margin" head={["Respondents", "Effective sample size", "Design effect from weights", "Largest weight ÷ median", "Margin for a random sample of this effective size"]}>
              <tr>
                <td>{analysis.n.toLocaleString("en-US")}</td>
                <td>{Number.isFinite(analysis.kish.effectiveN) ? analysis.kish.effectiveN.toFixed(0) : <Missing>not computed</Missing>}</td>
                <td>{Number.isFinite(analysis.kish.deff) ? analysis.kish.deff.toFixed(2) : <Missing>not computed</Missing>}</td>
                <td>{Number.isFinite(analysis.kish.maxOverMedian) ? analysis.kish.maxOverMedian.toFixed(1) : <Missing>not computed</Missing>}</td>
                <td>{Number.isFinite(analysis.marginPoints) ? `±${analysis.marginPoints.toFixed(1)} points` : <Missing>not computed</Missing>}</td>
              </tr>
            </Table>
            <p className="poll-honest">{MARGIN_CAVEAT} The design effect here comes from the weights only; clustering and the sampling method are not counted.</p>
            <Table caption="Fit to targets" head={["Trait", "Category", "Target", "Unweighted", "Weighted", "Respondents"]}>
              {analysis.rake!.fit.map((row) => (
                <tr key={`${row.dimension}-${row.category}`}>
                  <td>{row.dimension}</td><td>{row.category}</td>
                  <td>{pct(row.target * 100)}</td><td>{pct(row.unweighted * 100)}</td><td>{pct(row.weighted * 100)}</td><td>{row.respondents}</td>
                </tr>
              ))}
            </Table>
          </>
        )}
        <Table caption="Missing and left-out values by trait" head={["Trait", "Status", "Blank", "Left out", "Used", "Note"]}>
          {analysis.reports.map((report) => (
            <tr key={report.id}>
              <td>{report.label}</td>
              <td>{report.status === "used" ? "Weighted" : report.status === "blocked" ? "Blocked" : "Not used"}</td>
              <td>{report.status === "used" ? report.blank : <Missing>not counted</Missing>}</td>
              <td>{report.status === "used" ? report.leftOut : <Missing>not counted</Missing>}</td>
              <td>{report.status === "used" ? report.answered : <Missing>not counted</Missing>}</td>
              <td>{report.status === "used" ? "Blank and left-out respondents are kept and not adjusted on this trait." : report.reason}</td>
            </tr>
          ))}
        </Table>
      </Results>

      {usable ? (
        <>
          <h3>Toplines and crosstabs</h3>
          <fieldset className="poll-fieldset">
            <legend>Questions to tabulate (columns in your file)</legend>
            <div className="poll-checks">
              {table.headers.map((header) => <Check key={header} label={header} checked={w.questions.includes(header)} onChange={(on) => w.setQuestion(header, on)} />)}
            </div>
          </fieldset>
          <div className="poll-field">
            <label htmlFor="poll-banner">Cross each question by (optional)</label>
            <select id="poll-banner" value={banner} onChange={(event) => w.setBanner(event.target.value)}>
              <option value="">No crosstab</option>
              {table.headers.map((header) => <option key={header} value={header}>{header}</option>)}
            </select>
          </div>
          <Results label="Toplines">
            {toplines.map((item) => item.ok ? (
              <Table key={item.question} caption={`${item.question} — answered ${item.answered}, blank ${item.blank} (blank is not in the percentages)`} head={["Answer", "n", "Unweighted", usable.kind === "weighted" ? "Weighted" : "Weighted (same: no weights)"]}>
                {item.rows.map((row) => <tr key={row.label}><td>{row.label}</td><td>{row.n}</td><td>{pct(row.unweightedPercent)}</td><td>{pct(row.weightedPercent)}</td></tr>)}
              </Table>
            ) : <p key={item.question}><strong>{item.question}:</strong> <Missing>{item.reason}</Missing></p>)}
            {crosstabs.map((item) => !item.ok ? <p key={item.question}><strong>{item.question} by {item.banner}:</strong> <Missing>{item.reason}</Missing></p> : (
              <div key={item.question}>
                <Table caption={`${item.question} by ${item.banner}: column percentages, weighted`} head={["Answer", ...item.columns.map((column) => column.label)]}>
                  {item.rowLabels.map((label, row) => <tr key={label}><td>{label}</td>{item.columns.map((column) => <td key={column.label}>{column.percents[row] === null ? <Missing>n&lt;{MIN_COLUMN_BASE}</Missing> : pct(column.percents[row])}</td>)}</tr>)}
                  <tr><th scope="row">Respondents (n)</th>{item.columns.map((column) => <td key={column.label}>{column.n}</td>)}</tr>
                  <tr><th scope="row">Margin, random sample of effective size</th>{item.columns.map((column) => <td key={column.label}>{column.suppressed || !Number.isFinite(column.marginPoints) ? <Missing>not shown</Missing> : `±${column.marginPoints.toFixed(1)} pts`}</td>)}</tr>
                </Table>
                {item.columns.some((column) => column.suppressed) ? <p className="poll-warning" role="note">Columns with fewer than {MIN_COLUMN_BASE} respondents show no percentages: a share of so few people is not stable enough to report.</p> : null}
              </div>
            ))}
            {w.questions.length === 0 ? <p className="muted">Tick the columns that hold your survey questions.</p> : null}
          </Results>
          <ExportButtons files={[
            { label: "weighted file (CSV)", filename: "responses-weighted.csv", text: weightedCsv(table.headers, table.rows, usable.weights), type: "text/csv" },
            ...(toplines.length > 0 ? [
              { label: "toplines (Markdown)", filename: "toplines.md", text: toplinesMarkdown(toplines, { n: usable.n, effectiveN: usable.kind === "weighted" ? usable.kish.effectiveN : null, weighted: usable.kind === "weighted" }), type: "text/markdown" },
              { label: "toplines (CSV)", filename: "toplines.csv", text: toplinesCsv(toplines), type: "text/csv" },
            ] : []),
            ...crosstabs.map((item, index) => ({ label: `crosstab ${index + 1} (CSV)`, filename: `crosstab-${index + 1}.csv`, text: crosstabCsv(item), type: "text/csv" })),
          ]} />
        </>
      ) : null}
    </section>
  );
}
