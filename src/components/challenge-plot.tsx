"use client";

import { useRef, useState, type PointerEvent } from "react";

export interface PlotPoint { readonly id: string; /** Percent of the plot's width and height, from the left and the bottom. */ readonly x: number; readonly y: number; readonly won: boolean; readonly title: string; readonly detail: string; readonly label?: Readonly<{ text: string; side: "left" | "right" | "above" | "below" }> }
export interface PlotTick { readonly at: number; readonly text: string }

const REACH = 28;

/** One dot for each challenge. Pointing near a dot names it; the list further down has every one in words. */
export function ChallengePlot({ points, across, up, split, summary }: { points: readonly PlotPoint[]; across: readonly PlotTick[]; up: readonly PlotTick[]; /** Where the column for people without a report ends. */ split: number; summary: string }) {
  const area = useRef<HTMLDivElement>(null), [active, setActive] = useState<PlotPoint | null>(null);
  const find = (event: PointerEvent) => {
    const box = area.current!.getBoundingClientRect(), x = event.clientX - box.left, y = box.bottom - event.clientY;
    let best: PlotPoint | null = null, least = REACH;
    for (const point of points) { const away = Math.hypot((point.x / 100) * box.width - x, (point.y / 100) * box.height - y) - (point.won ? 4 : 0); if (away < least) { least = away; best = point; } }
    setActive(best);
  };
  return (
    <div className="plot">
      <div className="plot-area" ref={area} role="img" aria-label={summary} onPointerMove={find} onPointerDown={find} onPointerLeave={() => setActive(null)}>
        {up.map(({ at, text }) => <span key={text} className="plot-up" style={{ bottom: `${at}%` }}><b>{text}</b></span>)}
        <span className="plot-split" style={{ left: `${split}%` }} />
        {across.map(({ at, text }) => <span key={text} className="plot-across" style={{ left: `${at}%` }}>{text}</span>)}
        {points.map((point) => <i key={point.id} className={`${point.won ? "won" : ""}${active?.id === point.id ? " active" : ""}`} style={{ left: `${point.x}%`, bottom: `${point.y}%` }} />)}
        {points.map(({ id, x, y, label }) => label && <span key={id} className={`plot-label ${label.side}`} style={{ left: `${x}%`, bottom: `${y}%` }}>{label.text}</span>)}
        {active && <div className={`plot-tip${active.x > 60 ? " left" : ""}${active.y > 60 ? " under" : ""}`} style={{ left: `${active.x}%`, bottom: `${active.y}%` }}><strong>{active.title}</strong><span>{active.detail}</span></div>}
      </div>
    </div>
  );
}
