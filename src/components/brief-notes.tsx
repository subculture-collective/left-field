"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";

import { downloadText } from "@/components/polling/download";
import { useStoredState } from "@/components/polling/stored";
import { WordButton } from "@/components/word-button";
import type { BriefNoteId } from "@/lib/seat-brief";

/**
 * The part of a seat brief a person writes. Everything typed stays in this
 * browser: nothing is sent, and a file on the reader's own disk moves the work
 * to another computer.
 */
interface Note { readonly text: string; readonly hours: string }
interface Workbook { readonly preparedFor: string; readonly preparedBy: string; readonly notes: Readonly<Record<BriefNoteId, Note>> }
const empty: Note = { text: "", hours: "" };
const BLANK: Workbook = { preparedFor: "", preparedBy: "", notes: { answer: empty, candidates: empty, holder: empty, money: empty, organizers: empty } };
export const NOTES_FILE = "left-field-brief-v1";

interface Store { readonly book: Workbook; readonly set: (next: (current: Workbook) => Workbook) => void }
const Notes = createContext<Store>({ book: BLANK, set: () => undefined });
const setNote = (id: BriefNoteId, patch: Partial<Note>) => (book: Workbook): Workbook => ({ ...book, notes: { ...book.notes, [id]: { ...book.notes[id], ...patch } } });
const written = (note: Note): boolean => note.text.trim() !== "";
const briefKey = (seatId: string): string => `left-field-brief:${seatId}`;

/** How many of a brief's sections this browser holds text for. */
export function useBriefProgress(seatId: string): Readonly<{ done: number; total: number }> {
  const [book] = useStoredState<Workbook>(briefKey(seatId), BLANK), notes = Object.values(book.notes);
  return { done: notes.filter(written).length, total: notes.length };
}

/** Reads a saved file; null when it is not one, or belongs to another seat. */
export function parseNotesFile(text: string, seatId: string): Workbook | "other_seat" | null {
  try {
    const file = JSON.parse(text) as { schema?: unknown; seat?: unknown; book?: { preparedFor?: unknown; preparedBy?: unknown; notes?: Record<string, { text?: unknown; hours?: unknown } | undefined> } };
    if (file.schema !== NOTES_FILE || !file.book) return null;
    if (file.seat !== seatId) return "other_seat";
    const string = (value: unknown): string => typeof value === "string" ? value : "";
    return { preparedFor: string(file.book.preparedFor), preparedBy: string(file.book.preparedBy), notes: Object.fromEntries((Object.keys(BLANK.notes) as BriefNoteId[]).map((id) => [id, { text: string(file.book!.notes?.[id]?.text), hours: string(file.book!.notes?.[id]?.hours) }])) as Workbook["notes"] };
  } catch { return null; }
}

export function BriefWorkbook({ seatId, seat, fileName, children }: { seatId: string; seat: string; fileName: string; children: ReactNode }) {
  const [book, set] = useStoredState<Workbook>(briefKey(seatId), BLANK), store = useMemo(() => ({ book, set }), [book, set]);
  const [message, setMessage] = useState(""), picker = useRef<HTMLInputElement>(null), done = Object.values(book.notes).filter(written).length, total = Object.keys(book.notes).length, anything = done > 0 || book.preparedFor !== "" || book.preparedBy !== "" || Object.values(book.notes).some((note) => note.hours !== "");
  async function open(file: File | undefined): Promise<void> {
    if (!file) return;
    const read = parseNotesFile(await file.text(), seatId);
    if (read === null) setMessage("That file is not a saved brief.");
    else if (read === "other_seat") setMessage("That file belongs to another seat. Open that seat’s brief and load it there.");
    else { set(() => read); setMessage("Loaded."); }
  }
  return (
    <Notes.Provider value={store}>
      <div className="brief-bar">
        <p><strong>{done} of {total}</strong> research sections written. What you type stays in this browser.</p>
        <div>
          <button type="button" className="button" onClick={() => window.print()}>Print or save as PDF</button>
          <WordButton fileName={fileName} title={`Seat brief: ${seat}`} footer={`Seat brief: ${seat}`} />
          <button type="button" disabled={!anything} onClick={() => { downloadText(`${fileName}.json`, JSON.stringify({ schema: NOTES_FILE, seat: seatId, book }, null, 2), "application/json"); setMessage("Saved to your downloads."); }}>Save notes to a file</button>
          <button type="button" onClick={() => picker.current?.click()}>Load a file</button>
          <button type="button" disabled={!anything} onClick={() => { if (window.confirm("Clear everything you wrote on this brief? This cannot be undone.")) { set(() => BLANK); setMessage("Cleared."); } }}>Clear</button>
          <input ref={picker} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Load a saved brief" onChange={(event) => { void open(event.target.files?.[0]); event.target.value = ""; }} />
        </div>
        <p role="status" aria-live="polite">{message}</p>
      </div>
      {children}
    </Notes.Provider>
  );
}

/** Who it is for and who made it. On paper an empty line is left out. */
export function BriefNames() {
  const { book, set } = useContext(Notes);
  return (
    <div className="brief-names">
      {([["preparedFor", "Prepared for"], ["preparedBy", "Prepared by"]] as const).map(([key, label]) => (
        <p key={key} className={book[key].trim() === "" ? "brief-unset" : undefined}>
          <label htmlFor={`brief-${key}`}>{label}</label>
          <input id={`brief-${key}`} value={book[key]} autoComplete="off" onChange={(event) => { const { value } = event.target; set((current) => ({ ...current, [key]: value })); }} />
          <span className="brief-paper">{book[key]}</span>
        </p>
      ))}
    </div>
  );
}

export function BriefNote({ id, title, ask, find, look }: { id: BriefNoteId; title: string; ask: string; find: readonly string[]; look?: ReactNode }) {
  const { book, set } = useContext(Notes), note = book.notes[id], filled = written(note);
  return (
    <div className={`brief-note${filled ? " brief-written" : ""}`}>
      <label htmlFor={`note-${id}`}>{title}</label>
      <p className="brief-ask" id={`note-${id}-ask`}>{ask}</p>
      <textarea id={`note-${id}`} aria-describedby={`note-${id}-ask`} rows={5} value={note.text} onChange={(event) => { const { value } = event.target; set(setNote(id, { text: value })); }} />
      <div className="brief-paper brief-text">{filled ? note.text : <p className="brief-blank">Not researched yet.</p>}</div>
      <div className="brief-find"><p>To find out:</p><ul>{find.map((item) => <li key={item}>{item}</li>)}</ul>{look}</div>
      <p className="brief-hours"><label htmlFor={`hours-${id}`}>Hours this took</label><input id={`hours-${id}`} inputMode="decimal" autoComplete="off" value={note.hours} onChange={(event) => { const { value } = event.target; set(setNote(id, { hours: value })); }} /></p>
    </div>
  );
}

/** The last page's list of what a person had to find, and what it cost in hours. */
export function BriefHours({ rows }: { rows: readonly Readonly<{ id: BriefNoteId; title: string }>[] }) {
  const { book } = useContext(Notes), hours = rows.map(({ id }) => Number(book.notes[id].hours.replace(",", "."))), counted = hours.filter((value, index) => book.notes[rows[index]!.id].hours.trim() !== "" && Number.isFinite(value));
  return (
    <table className="brief-hours-table">
      <thead><tr><th scope="col">Found by hand</th><th scope="col">State</th><th scope="col">Hours</th></tr></thead>
      <tbody>{rows.map(({ id, title }) => <tr key={id}><th scope="row">{title}</th><td>{written(book.notes[id]) ? "Written" : "Not researched yet"}</td><td>{book.notes[id].hours.trim() || "—"}</td></tr>)}</tbody>
      {counted.length > 0 && <tfoot><tr><th scope="row">Total</th><td /><td>{new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(counted.reduce((sum, value) => sum + value, 0))}</td></tr></tfoot>}
    </table>
  );
}
