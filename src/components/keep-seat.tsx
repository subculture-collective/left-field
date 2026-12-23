"use client";

import { useState } from "react";

import { useStoredState } from "@/components/polling/stored";
import { PrivateLink } from "@/components/private-page";
import { cleanList, drop, EMPTY_LIST, keep, WATCH_KEY, WATCH_LIMIT, type WatchList } from "@/lib/watch-list";

/** The reader's own list of seats. It is kept in this browser and nowhere else. */
export const useWatchList = () => useStoredState<WatchList>(WATCH_KEY, EMPTY_LIST, cleanList);
const YourSeats = () => <PrivateLink href="/tools/my-seats">See your seats</PrivateLink>;

/** Puts one seat on the reader's list, or takes it off again. */
export function KeepSeat({ id, label, link = false }: { id: string; label: string; link?: boolean }) {
  const [list, set] = useWatchList(), kept = list.seats.some((seat) => seat.id === id), full = !kept && list.seats.length >= WATCH_LIMIT;
  return (
    <span className="keep-seat">
      <button type="button" aria-pressed={kept} disabled={full} onClick={() => set((current) => kept ? drop(current, id) : keep(current, [id]))}>{kept ? <><span aria-hidden="true">✓ </span>Kept</> : "Keep this seat"}<span className="sr-only"> {label}</span></button>
      {full && <small>Your list holds {WATCH_LIMIT} seats, the most it can.</small>}
      {link && kept && <YourSeats />}
    </span>
  );
}

/** Keeps every seat ticked in the form named `form`. */
export function KeepTicked({ form }: { form: string }) {
  const [list, set] = useWatchList(), [message, setMessage] = useState("");
  function keepTicked(): void {
    const chosen = new FormData(document.getElementById(form) as HTMLFormElement).getAll("seats").map(String), added = chosen.filter((id) => !list.seats.some((seat) => seat.id === id)), room = WATCH_LIMIT - list.seats.length;
    set((current) => keep(current, chosen));
    setMessage(chosen.length === 0 ? "Tick a seat first." : added.length === 0 ? "Already on your list." : added.length > room ? `${room} added. Your list holds ${WATCH_LIMIT} seats, the most it can.` : `${added.length} ${added.length === 1 ? "seat" : "seats"} added to your list.`);
  }
  return (
    <>
      <button type="button" className="button" onClick={keepTicked}>Keep ticked seats</button>
      <span className="keep-said" role="status">{message}{list.seats.length > 0 && message && <> <YourSeats /></>}</span>
    </>
  );
}
