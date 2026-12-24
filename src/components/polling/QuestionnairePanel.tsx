"use client";

import { useId } from "react";

import { addCustom, addFromBank, DEFAULT_FIELDS, FIELD_LABELS, instructionsFor, LINT_INTRO, lintItem, moveItem, orderWarnings, QUESTION_BANK, removeBank, removeItem, SECTIONS, toCodebookCsv, toMarkdown, toPlainText, updateItem, type Draft, type Fields, type Rotation } from "@/lib/polling/questionnaire";

import { Check, ExportButtons, Field } from "./parts";

const ROTATIONS: readonly { value: Rotation; label: string }[] = [
  { value: "none", label: "Fixed order" },
  { value: "options", label: "Rotate answer choices" },
  { value: "items", label: "Rotate order of questions in a group" },
  { value: "split", label: "Show each person only one of the group" },
];

function ItemEditor({ draft, onChange, uid, number }: { draft: Draft; onChange: (draft: Draft) => void; uid: string; number: number }) {
  const item = draft.items.find((candidate) => candidate.uid === uid)!;
  const index = draft.items.indexOf(item);
  const id = useId();
  const findings = lintItem(item, draft.fields);
  const notes = instructionsFor(item);
  return (
    <li className="poll-item" aria-label={`Question ${number}: ${item.title}`}>
      <div className="poll-item-head">
        <h4>Q{number}. {item.title}</h4>
        {item.rotation !== "none" ? <span className="poll-badge">{ROTATIONS.find((option) => option.value === item.rotation)?.label}</span> : null}
        <div className="poll-actions" role="group" aria-label={`Move or remove question ${number}`}>
          <button type="button" className="poll-button poll-button-quiet" disabled={index === 0} aria-label={`Move question ${number} up`} onClick={() => onChange(moveItem(draft, uid, -1))}>Up</button>
          <button type="button" className="poll-button poll-button-quiet" disabled={index === draft.items.length - 1} aria-label={`Move question ${number} down`} onClick={() => onChange(moveItem(draft, uid, 1))}>Down</button>
          <button type="button" className="poll-button poll-button-quiet" aria-label={`Remove question ${number}`} onClick={() => onChange(removeItem(draft, uid))}>Remove</button>
        </div>
      </div>
      <div className="poll-field">
        <label htmlFor={`${id}-text`}>Question wording</label>
        <textarea id={`${id}-text`} rows={3} value={item.text} onChange={(event) => onChange(updateItem(draft, uid, { text: event.target.value }))} />
      </div>
      <div className="poll-field">
        <label htmlFor={`${id}-options`}>Answer choices, one per line (leave empty for an open answer)</label>
        <textarea id={`${id}-options`} rows={Math.min(8, Math.max(3, item.options.length + 1))} value={item.options.join("\n")} onChange={(event) => onChange(updateItem(draft, uid, { options: event.target.value.split("\n") }))} />
      </div>
      <div className="poll-field">
        <label htmlFor={`${id}-rotation`}>Order</label>
        <select id={`${id}-rotation`} value={item.rotation} onChange={(event) => onChange(updateItem(draft, uid, { rotation: event.target.value as Rotation }))}>
          {ROTATIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </div>
      {notes.length > 0 ? <p className="poll-reason">{notes.join(" ")}</p> : null}
      {item.note ? <p className="poll-reason">Why this form: {item.note}</p> : null}
      <div role="status" aria-live="polite">
        {findings.length > 0 ? (
          <ul className="poll-lint" aria-label={`Wording prompts for question ${number}`}>
            {findings.map((finding) => <li key={`${finding.rule}-${finding.match}`}><strong>Reread: </strong>{finding.explanation}{finding.rule !== "no-dont-know" && finding.rule !== "one-sided" ? <> <span className="poll-reason">Matched: “{finding.match}”.</span></> : null}</li>)}
          </ul>
        ) : null}
      </div>
    </li>
  );
}

export function QuestionnairePanel({ draft, onChange, office }: { draft: Draft; onChange: (draft: Draft) => void; office?: string }) {
  const warnings = orderWarnings(draft.items);
  const ticked = new Set(draft.items.map((item) => item.bankId));
  const setField = (key: keyof Fields) => (value: string) => onChange({ ...draft, fields: { ...draft.fields, [key]: value } });
  const text = toPlainText(draft);
  return (
    <div className="poll-panel">
      <section aria-labelledby="poll-q-fields">
        <h2 id="poll-q-fields">Names and office</h2>
        <p className="muted">What you type here goes into every question that needs it. Anything left empty shows in the question as [candidate A] or [office], with a warning, so that you do not send it out unfinished.</p>
        <div className="poll-grid">
          {(Object.keys(DEFAULT_FIELDS) as (keyof Fields)[]).map((key) => <Field key={key} label={FIELD_LABELS[key]} value={draft.fields[key]} onChange={setField(key)} inputMode="text" />)}
        </div>
        {office && draft.fields.office.trim() !== office && <p><button type="button" className="poll-button" onClick={() => setField("office")(office)}>Use “{office}” as the office</button></p>}
      </section>

      <section aria-labelledby="poll-q-bank">
        <h2 id="poll-q-bank">Question bank</h2>
        <p className="muted">Tick a question to add it. Each is in a neutral, standard form. Ticked questions are placed in the default order below and can be moved.</p>
        {SECTIONS.filter((section) => QUESTION_BANK.some((question) => question.section === section.id)).map((section) => (
          <fieldset key={section.id} className="poll-fieldset">
            <legend>{section.title}</legend>
            <p className="poll-reason">{section.why}</p>
            {QUESTION_BANK.filter((question) => question.section === section.id).map((question) => (
              <Check key={question.id} label={question.title} checked={ticked.has(question.id)} hint={question.rotation !== "none" ? `Needs rotation: ${ROTATIONS.find((option) => option.value === question.rotation)?.label.toLowerCase()}.` : undefined} onChange={(on) => onChange(on ? addFromBank(draft, question.id) : removeBank(draft, question.id))} />
            ))}
          </fieldset>
        ))}
      </section>

      <section aria-labelledby="poll-q-list">
        <h2 id="poll-q-list">Your questionnaire ({draft.items.length})</h2>
        <p className="poll-reason">{LINT_INTRO}</p>
        <div role="status" aria-live="polite">
          {warnings.length > 0 ? <ul className="poll-lint" aria-label="Order warnings">{warnings.map((warning) => <li key={warning}><strong>Order: </strong>{warning}</li>)}</ul> : null}
        </div>
        {draft.items.length === 0 ? <p className="muted">Nothing ticked yet.</p> : (
          <ol className="poll-items">{draft.items.map((item, index) => <ItemEditor key={item.uid} draft={draft} onChange={onChange} uid={item.uid} number={index + 1} />)}</ol>
        )}
        <div className="poll-actions"><button type="button" className="poll-button" onClick={() => onChange(addCustom(draft))}>Add your own question</button></div>
      </section>

      <section aria-labelledby="poll-q-export">
        <h2 id="poll-q-export">Export</h2>
        <p className="muted">Plain text and Markdown list each question in order with its answer choices and a note where an order must be randomised. The codebook has one row per answer choice with its value code.</p>
        <ExportButtons files={[
          { label: "plain text", filename: "questionnaire.txt", text },
          { label: "Markdown", filename: "questionnaire.md", text: toMarkdown(draft), type: "text/markdown" },
          { label: "codebook (CSV)", filename: "codebook.csv", text: toCodebookCsv(draft), type: "text/csv" },
        ]} />
        <details className="poll-details"><summary>Preview the plain text</summary><pre className="poll-pre" tabIndex={0}>{text}</pre></details>
      </section>
    </div>
  );
}
