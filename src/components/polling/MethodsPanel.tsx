"use client";

import { buildMethods, renderMethods, SELECTION_OPTIONS, type MethodsFacts, type MethodsInputs, type Selection } from "@/lib/polling/methods";

import { ExportButtons, Field, TextArea } from "./parts";

export function MethodsPanel({ inputs, onChange, facts }: { inputs: MethodsInputs; onChange: (patch: Partial<MethodsInputs>) => void; facts: MethodsFacts }) {
  const sections = buildMethods(inputs, facts);
  const markdown = renderMethods(sections, facts.wording, "markdown");
  const text = renderMethods(sections, facts.wording, "text");
  const set = (key: keyof MethodsInputs) => (value: string) => onChange({ [key]: value });
  const gaps = (text.match(/\[not stated:/g) ?? []).length;
  return (
    <div className="poll-panel">
      <section aria-labelledby="poll-m-inputs">
        <h2 id="poll-m-inputs">What to say about the poll</h2>
        <p className="muted">The statement follows the disclosure items named by the AAPOR Transparency Initiative. Size, weighting and margin are filled from the other tabs when you have used them. Anything left empty stays visible in the text as “[not stated: …]”.</p>
        <div className="poll-grid">
          <Field label="Who paid for or commissioned the poll" value={inputs.sponsor} onChange={set("sponsor")} inputMode="text" />
          <Field label="Who collected the data" value={inputs.fieldwork} onChange={set("fieldwork")} inputMode="text" />
          <Field label="Population the poll describes" value={inputs.population} onChange={set("population")} inputMode="text" placeholder="for example, registered voters in the district" />
          <Field label="List or frame people were drawn from" value={inputs.frame} onChange={set("frame")} inputMode="text" />
          <div className="poll-field">
            <label htmlFor="poll-m-selection">How people were chosen</label>
            <select id="poll-m-selection" value={inputs.selection} onChange={(event) => onChange({ selection: event.target.value as Selection })}>
              {SELECTION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
          <Field label="Mode" value={inputs.mode} onChange={set("mode")} inputMode="text" placeholder="text to web, phone, online panel" />
          <Field label="Languages" value={inputs.languages} onChange={set("languages")} inputMode="text" />
          <Field label="Dates of fieldwork" value={inputs.dates} onChange={set("dates")} inputMode="text" />
          <Field label="Records contacted" value={inputs.contacted} onChange={set("contacted")} inputMode="text" />
          <Field label="Response rate and how it was defined" value={inputs.responseRate} onChange={set("responseRate")} inputMode="text" />
          <Field label="Source of weighting targets (used when you typed your own)" value={inputs.targetSource} onChange={set("targetSource")} inputMode="text" />
          <Field label="Where to send questions" value={inputs.contact} onChange={set("contact")} inputMode="text" />
        </div>
        <TextArea label="Anything else a reader should know (optional)" rows={3} value={inputs.other} onChange={set("other")} />
      </section>

      <section aria-labelledby="poll-m-out">
        <h2 id="poll-m-out">Statement</h2>
        <p role="status" aria-live="polite" className={gaps > 0 ? "poll-warning" : "muted"}>{gaps > 0 ? `${gaps} item${gaps === 1 ? "" : "s"} not stated yet. Fill them in before you publish.` : "Every item is stated."}</p>
        <div className="poll-statement" tabIndex={0} role="group" aria-label="Methods statement">
          {sections.map((section) => <p key={section.heading}><strong>{section.heading}.</strong> {section.body}</p>)}
          {facts.wording ? <pre className="poll-pre">{facts.wording}</pre> : null}
        </div>
        <ExportButtons files={[
          { label: "Markdown", filename: "methods.md", text: markdown, type: "text/markdown" },
          { label: "plain text", filename: "methods.txt", text },
        ]} />
      </section>
    </div>
  );
}
