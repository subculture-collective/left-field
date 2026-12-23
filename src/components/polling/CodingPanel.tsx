"use client";

import { useId, useMemo, useState } from "react";

import { agreement, codeAnswers, finalCodes, kappaWords, needsHandCoding, STARTER_THEMES, themeReport, tone, TONE_LABELS, TONE_NOTE, type Theme } from "@/lib/polling/coding";
import { toCsv } from "@/lib/polling/csv";

import { pct } from "./download";
import { Check, ExportButtons, Missing, Results, Table, TextArea } from "./parts";
import type { Coding } from "./useCoding";
import type { Weighting } from "./useWeighting";

const SAMPLE_SIZE = 20;
const slug = (label: string, taken: ReadonlySet<string>): string => {
  const base = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "theme";
  let id = base, number = 2;
  while (taken.has(id)) id = `${base}-${number++}`;
  return id;
};

function ThemeEditor({ themes, onChange }: { themes: readonly Theme[]; onChange: (themes: Theme[]) => void }) {
  const [label, setLabel] = useState("");
  const labelId = useId();
  const edit = (id: string, patch: Partial<Theme>) => onChange(themes.map((theme) => (theme.id === id ? { ...theme, ...patch } : theme)));
  return (
    <section aria-labelledby="poll-c-themes">
      <h2 id="poll-c-themes">Themes</h2>
      <p className="muted">Each theme is a list of keywords, one per line. “rent” also finds “rents” and “renting”. End a word with * to match any word that starts with it (“evict*”). Several words in a row match only together. An answer can fall in more than one theme.</p>
      {themes.map((theme) => (
        <fieldset key={theme.id} className="poll-fieldset">
          <legend>{theme.label}</legend>
          <TextArea label={`Keywords for ${theme.label}`} rows={3} value={theme.keywords.join("\n")} onChange={(value) => edit(theme.id, { keywords: value.split("\n").map((line) => line.trim()).filter(Boolean) })} />
          <button type="button" className="poll-button poll-button-quiet" onClick={() => onChange(themes.filter((candidate) => candidate.id !== theme.id))}>Remove {theme.label}</button>
        </fieldset>
      ))}
      <div className="poll-field">
        <label htmlFor={labelId}>New theme name</label>
        <input id={labelId} value={label} onChange={(event) => setLabel(event.target.value)} />
      </div>
      <div className="poll-actions">
        <button type="button" className="poll-button" disabled={label.trim() === ""} onClick={() => { onChange([...themes, { id: slug(label.trim(), new Set(themes.map((theme) => theme.id))), label: label.trim(), keywords: [] }]); setLabel(""); }}>Add theme</button>
        <button type="button" className="poll-button poll-button-quiet" onClick={() => onChange([...STARTER_THEMES])}>Reset to the starter themes</button>
      </div>
    </section>
  );
}

export function CodingPanel({ w, coding, themes, onThemes, toneOn, onTone }: { w: Weighting; coding: Coding; themes: readonly Theme[]; onThemes: (themes: Theme[]) => void; toneOn: boolean; onTone: (on: boolean) => void }) {
  const table = w.table;
  const column = table && table.headers.includes(coding.column) ? table.headers.indexOf(coding.column) : -1;
  const texts = useMemo(() => (table && column >= 0 ? table.rows.map((row) => row[column] ?? "") : []), [table, column]);
  const rows = useMemo(() => codeAnswers(texts, themes), [texts, themes]);
  const analysis = w.analysis;
  const weighted = analysis !== null && (analysis.kind === "weighted" || analysis.kind === "unweighted") ? analysis : null;
  const weights = useMemo(() => weighted?.weights ?? new Float64Array(texts.length).fill(1), [weighted, texts.length]);
  const report = useMemo(() => themeReport(rows, themes, coding.hand, weights), [rows, themes, coding.hand, weights]);
  const uncoded = needsHandCoding(rows, coding.hand);
  const label = (id: string) => themes.find((theme) => theme.id === id)?.label ?? id;
  const sample = useMemo(() => {
    const answered = rows.filter((row) => !row.blank);
    const step = Math.max(1, Math.floor(answered.length / SAMPLE_SIZE));
    return answered.filter((_, position) => position % step === 0).slice(0, SAMPLE_SIZE);
  }, [rows]);
  const sampleDone = sample.filter((row) => coding.blind[row.index] !== undefined);
  const blindResult = agreement(sampleDone.map((row) => coding.blind[row.index]!), sampleDone.map((row) => rows[row.index]!.auto[0] ?? "none"));
  const [firstList, setFirstList] = useState(""), [secondList, setSecondList] = useState("");
  const lines = (text: string) => text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== "");
  const typed = agreement(lines(firstList), lines(secondList));
  const lengthsDiffer = lines(firstList).length !== lines(secondList).length;

  return (
    <div className="poll-panel">
      <section aria-labelledby="poll-c-source">
        <h2 id="poll-c-source">Open-ended answers</h2>
        {!table ? <p className="muted">Load a responses file in the Weighting tab first. The answers stay in this browser tab.</p> : (
          <div className="poll-field">
            <label htmlFor="poll-c-column">Column that holds the open-ended answers</label>
            <select id="poll-c-column" value={coding.column} onChange={(event) => coding.chooseColumn(event.target.value)}>
              <option value="">Choose a column</option>
              {table.headers.map((header) => <option key={header} value={header}>{header}</option>)}
            </select>
          </div>
        )}
        {table && analysis && analysis.kind === "blocked" ? <p className="poll-reason">Weights are not available yet, so the shares below are unweighted. See the Weighting tab.</p> : null}
        {weighted?.kind === "unweighted" ? <p className="poll-reason">No weighting is set up, so the shares below are unweighted.</p> : null}
      </section>

      <ThemeEditor themes={themes} onChange={onThemes} />

      {column >= 0 ? (
        <>
          <section aria-labelledby="poll-c-report">
            <h2 id="poll-c-report">Theme shares</h2>
            <Results label="Theme share results">
              <Table caption={`Share of ${report.answered} people who answered, ${weighted?.kind === "weighted" ? "weighted" : "unweighted"}. An answer can be in several themes, so shares add to more than 100%.`} head={["Theme", "Answers", "Share", "Of which coded by hand"]}>
                {report.shares.map((share) => <tr key={share.themeId}><td>{share.label}</td><td>{share.n}</td><td>{pct(share.weightedPercent)}</td><td>{share.byHand}</td></tr>)}
                <tr><td>No theme yet</td><td>{report.uncoded}</td><td>{pct(report.uncodedWeightedPercent)}</td><td><Missing>not coded</Missing></td></tr>
              </Table>
              <p className="muted">{report.blank} blank answer{report.blank === 1 ? "" : "s"} are left out of the base, not counted as no theme. {uncoded.length} answer{uncoded.length === 1 ? "" : "s"} matched no keyword and still need hand coding.</p>
            </Results>
            <ExportButtons files={[{ label: "coded answers (CSV)", filename: "coded-answers.csv", type: "text/csv", text: toCsv([["row", "answer", "themes", "coded_by"], ...rows.filter((row) => !row.blank).map((row) => [row.index + 2, row.text, finalCodes(row, coding.hand).map(label).join("; "), coding.hand[row.index] !== undefined ? "hand" : row.auto.length > 0 ? "keywords" : "not coded"])]) }]} />
          </section>

          <section aria-labelledby="poll-c-hand">
            <h2 id="poll-c-hand">Answers to code by hand ({uncoded.length})</h2>
            <p className="muted">These matched no keyword. Pick the theme that fits and your choice replaces the automatic code and stays until you change it. To mark an answer as fitting none, pick “No theme”.</p>
            <ul className="poll-items">
              {uncoded.slice(0, 25).map((row) => (
                <li key={row.index} className="poll-item">
                  <p className="poll-quote">{row.text}</p>
                  <div className="poll-checks" role="group" aria-label={`Themes for row ${row.index + 2}`}>
                    {themes.map((theme) => <Check key={theme.id} label={theme.label} checked={false} onChange={() => coding.setHandCodes(row.index, [theme.id])} />)}
                    <Check label="No theme" checked={false} onChange={() => coding.setHandCodes(row.index, [])} />
                  </div>
                </li>
              ))}
            </ul>
            {uncoded.length > 25 ? <p className="muted">Showing the first 25 of {uncoded.length}. Add keywords to catch more, or code these and return.</p> : null}
            {Object.keys(coding.hand).length > 0 ? (
              <div>
                <h3>Your hand codes ({Object.keys(coding.hand).length})</h3>
                <ul className="poll-items">
                  {Object.entries(coding.hand).map(([index, codes]) => (
                    <li key={index} className="poll-item">
                      <p className="poll-quote">{rows[Number(index)]?.text}</p>
                      <p>Coded: {codes.length > 0 ? codes.map(label).join(", ") : "No theme"}. <button type="button" className="poll-button poll-button-quiet" onClick={() => coding.setHandCodes(Number(index), null)}>Undo</button></p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section aria-labelledby="poll-c-tone">
            <h2 id="poll-c-tone">Tone (optional)</h2>
            <p className="poll-honest">{TONE_NOTE}</p>
            <Check label="Show a rough tone for each answer" checked={toneOn} onChange={onTone} />
            {toneOn ? <ToneTable rows={rows} texts={texts} weights={weights} /> : null}
          </section>

          <section aria-labelledby="poll-c-blind">
            <h2 id="poll-c-blind">Second look at {sample.length} answers</h2>
            <p className="muted">Code these without seeing the automatic result, picking the one theme that fits best. Agreement is measured against the automatic first theme, so it checks the keyword lists. It is a spot check, not a proof.</p>
            <ul className="poll-items">
              {sample.map((row) => (
                <li key={row.index} className="poll-item">
                  <p className="poll-quote">{row.text}</p>
                  <div className="poll-field">
                    <label htmlFor={`poll-blind-${row.index}`}>Your theme for row {row.index + 2}</label>
                    <select id={`poll-blind-${row.index}`} value={coding.blind[row.index] ?? ""} onChange={(event) => coding.setBlindCode(row.index, event.target.value)}>
                      <option value="">Not coded yet</option>
                      {themes.map((theme) => <option key={theme.id} value={theme.id}>{theme.label}</option>)}
                      <option value="none">None of these</option>
                    </select>
                  </div>
                </li>
              ))}
            </ul>
            <div role="status" aria-live="polite">{sampleDone.length > 0 ? <AgreementLine result={blindResult} /> : <p className="muted">Agreement appears once you code some of the answers above.</p>}</div>
          </section>
        </>
      ) : null}

      <section aria-labelledby="poll-c-agree">
        <h2 id="poll-c-agree">Agreement calculator</h2>
        <p className="muted">Paste each coder’s codes for the same answers, one per line, in the same order.</p>
        <div className="poll-grid">
          <TextArea label="Coder A" rows={6} value={firstList} onChange={setFirstList} />
          <TextArea label="Coder B" rows={6} value={secondList} onChange={setSecondList} />
        </div>
        <div role="status" aria-live="polite">
          {lengthsDiffer && (firstList || secondList) ? <p className="poll-warning">The lists have {lines(firstList).length} and {lines(secondList).length} lines; only the first {typed.n} pairs are compared.</p> : null}
          {typed.n > 0 ? <AgreementLine result={typed} /> : null}
        </div>
      </section>
    </div>
  );
}

function AgreementLine({ result }: { result: ReturnType<typeof agreement> }) {
  return (
    <Table caption="Agreement between two codings" head={["Answers compared", "Agreed", "Percent agreement", "Cohen’s kappa"]}>
      <tr>
        <td>{result.n}</td><td>{result.agree}</td><td>{pct(result.percent)}</td>
        <td>{result.kappa === null ? <Missing>{result.kappaNote}</Missing> : <>{result.kappa.toFixed(2)} ({kappaWords(result.kappa)}, by a common convention)</>}</td>
      </tr>
    </Table>
  );
}

function ToneTable({ rows, texts, weights }: { rows: ReturnType<typeof codeAnswers>; texts: readonly string[]; weights: ArrayLike<number> }) {
  const results = useMemo(() => rows.map((row) => (row.blank ? null : tone(texts[row.index]!))), [rows, texts]);
  const totals = TONE_LABELS.map((name) => {
    let count = 0, weight = 0, base = 0;
    results.forEach((result, index) => { if (!result) return; base += weights[index]!; if (result.label === name) { count++; weight += weights[index]!; } });
    return { name, count, percent: base > 0 ? (weight / base) * 100 : NaN };
  });
  return (
    <>
      <Table caption="Rough tone of answers (weighted share of people who answered)" head={["Tone", "Answers", "Share"]}>
        {totals.map((row) => <tr key={row.name}><td>{row.name}</td><td>{row.count}</td><td>{pct(row.percent)}</td></tr>)}
      </Table>
      <details className="poll-details">
        <summary>Show the words behind each answer</summary>
        <Table caption="Words that set each answer’s tone" head={["Answer", "Tone", "Positive words", "Negative words"]}>
          {results.flatMap((result, index) => (result ? [<tr key={index}><td>{texts[index]}</td><td>{result.label}</td><td>{result.positiveWords.join(", ") || "—"}</td><td>{result.negativeWords.join(", ") || "—"}</td></tr>] : [])).slice(0, 200)}
        </Table>
      </details>
    </>
  );
}
