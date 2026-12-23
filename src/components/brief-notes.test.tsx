// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BRIEF_NOTE_IDS, BRIEF_NOTES } from "@/lib/seat-brief";

import { BriefHours, BriefNames, BriefNote, BriefWorkbook, NOTES_FILE, parseNotesFile } from "./brief-notes";

afterEach(() => { cleanup(); window.localStorage.clear(); vi.restoreAllMocks(); });
const brief = (seatId = "seat_test") => render(
  <BriefWorkbook seatId={seatId} seat="Test seat" fileName="seat-brief-test">
    <BriefNames />
    {BRIEF_NOTE_IDS.map((id) => <BriefNote key={id} id={id} {...BRIEF_NOTES[id]} />)}
    <BriefHours rows={BRIEF_NOTE_IDS.map((id) => ({ id, title: BRIEF_NOTES[id].title }))} />
  </BriefWorkbook>,
);
const box = (label: string) => screen.getByLabelText(label) as HTMLTextAreaElement;
const saved = (seat: string) => JSON.stringify({ schema: NOTES_FILE, seat, book: { preparedFor: "A committee", notes: { answer: { text: "Not yet.", hours: "2" } } } });

describe("a brief's hand-written sections", () => {
  it("say they are empty until someone writes them", () => {
    brief();
    expect(screen.getAllByText("Not researched yet.")).toHaveLength(BRIEF_NOTE_IDS.length);
    fireEvent.change(box("Should we run here?"), { target: { value: "Yes, if the runner-up runs again." } });
    expect(screen.getAllByText("Not researched yet.")).toHaveLength(BRIEF_NOTE_IDS.length - 1);
    expect(document.querySelector(".brief-bar")!.textContent).toContain("1 of 5");
  });
  it("stay in this browser and belong to one seat", () => {
    brief();
    fireEvent.change(box("The holder’s record"), { target: { value: "Voted against rent caps." } });
    cleanup(); brief();
    expect(box("The holder’s record").value).toBe("Voted against rent caps.");
    cleanup(); brief("seat_other");
    expect(box("The holder’s record").value).toBe("");
  });
  it("add up the hours, and count only real numbers", () => {
    brief();
    const hours = screen.getAllByLabelText("Hours this took");
    fireEvent.change(hours[0]!, { target: { value: "1.5" } }); fireEvent.change(hours[1]!, { target: { value: "2,5" } }); fireEvent.change(hours[2]!, { target: { value: "a day" } });
    expect(document.querySelector("tfoot")!.textContent).toBe("Total4");
  });
  it("are cleared only after a yes", () => {
    brief();
    fireEvent.change(box("Prepared for"), { target: { value: "A committee" } });
    const ask = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(box("Prepared for").value).toBe("A committee");
    ask.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(box("Prepared for").value).toBe("");
  });
  it("load from a file saved on this seat, and refuse any other", async () => {
    brief();
    const load = (text: string) => fireEvent.change(screen.getByLabelText("Load a saved brief"), { target: { files: [{ name: "brief.json", text: async () => text }] } });
    load(saved("seat_other"));
    await screen.findByText(/belongs to another seat/);
    load("not a brief");
    await screen.findByText("That file is not a saved brief.");
    load(saved("seat_test"));
    await screen.findByText("Loaded.");
    expect(box("Should we run here?").value).toBe("Not yet.");
    expect(box("Prepared for").value).toBe("A committee");
  });
});

describe("parseNotesFile", () => {
  it("drops anything that is not text", () => {
    expect(parseNotesFile(JSON.stringify({ schema: NOTES_FILE, seat: "s", book: { preparedBy: 4, notes: { money: { text: ["x"], hours: 2 } } } }), "s")).toMatchObject({ preparedBy: "", notes: { money: { text: "", hours: "" } } });
    expect(parseNotesFile("{}", "s")).toBeNull();
  });
});
