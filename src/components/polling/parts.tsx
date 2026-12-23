"use client";

import { useId, useState, type ReactNode } from "react";

import { copyText, downloadText } from "./download";

/** A labelled input with the reason for its starting value beside it. */
export function Field({ label, value, onChange, reason, unit, inputMode = "decimal", placeholder, type = "text" }: { label: string; value: string; onChange: (value: string) => void; reason?: string; unit?: string; inputMode?: "decimal" | "numeric" | "text"; placeholder?: string; type?: "text" | "number" }) {
  const id = useId();
  return (
    <div className="poll-field">
      <label htmlFor={id}>{label}{unit ? <span className="poll-unit"> ({unit})</span> : null}</label>
      <input id={id} type={type} inputMode={inputMode} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} aria-describedby={reason ? `${id}-why` : undefined} />
      {reason ? <small id={`${id}-why`} className="poll-reason">{reason}</small> : null}
    </div>
  );
}

export function TextArea({ label, value, onChange, rows = 3, hint }: { label: string; value: string; onChange: (value: string) => void; rows?: number; hint?: string }) {
  const id = useId();
  return (
    <div className="poll-field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} rows={rows} value={value} onChange={(event) => onChange(event.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint ? <small id={`${id}-hint`} className="poll-reason">{hint}</small> : null}
    </div>
  );
}

export function Check({ label, checked, onChange, hint }: { label: ReactNode; checked: boolean; onChange: (checked: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div className="poll-check">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} aria-describedby={hint ? `${id}-hint` : undefined} />
      <label htmlFor={id}>{label}</label>
      {hint ? <small id={`${id}-hint`} className="poll-reason">{hint}</small> : null}
    </div>
  );
}

/** Computed results sit in a polite live region so a screen reader hears them change. */
export function Results({ children, label }: { children: ReactNode; label: string }) {
  return <div className="poll-results" role="region" aria-label={label} aria-live="polite">{children}</div>;
}

export function Table({ caption, head, children }: { caption: string; head: readonly ReactNode[]; children: ReactNode }) {
  return (
    <div className="table-wrap poll-table-wrap" tabIndex={0} role="group" aria-label={caption}>
      <table className="poll-table">
        <caption>{caption}</caption>
        <thead><tr>{head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Missing({ children }: { children: ReactNode }) {
  return <span className="poll-missing">{children}</span>;
}

/** Copy and download buttons for one generated text. */
export function ExportButtons({ files }: { files: readonly { label: string; filename: string; text: string; type?: string }[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <div className="poll-actions">
      {files.map((file) => (
        <button key={file.filename} type="button" className="poll-button" onClick={() => downloadText(file.filename, file.text, file.type)}>Download {file.label}</button>
      ))}
      {files[0] ? (
        <button type="button" className="poll-button poll-button-quiet" onClick={async () => setCopied((await copyText(files[0]!.text)) ? `Copied ${files[0]!.label}.` : "Copy was blocked by the browser. Use the download instead.")}>Copy {files[0].label}</button>
      ) : null}
      <span role="status" className="poll-copied">{copied}</span>
    </div>
  );
}

export const show = (value: number, digits = 1, suffix = ""): ReactNode => (Number.isFinite(value) ? `${value.toFixed(digits)}${suffix}` : <Missing>not computed</Missing>);
