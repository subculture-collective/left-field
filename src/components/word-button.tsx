"use client";

import { useState } from "react";

import { saveFile } from "@/components/polling/download";
import { readBlocks, withPrintRules } from "@/lib/word-reader";

export function PrintButton({ className, children = "Print or save as PDF" }: { className?: string; children?: string }) {
  return <button type="button" className={className} onClick={() => window.print()}>{children}</button>;
}

/** Saves the page as a Word document a client can edit. The file is made in this browser and nothing is sent. */
export function WordButton({ fileName, title, footer, className }: { fileName: string; title: string; footer: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  async function save(): Promise<void> {
    try {
      const page = document.getElementById("content");
      if (!page) throw new Error("The page has no content to save.");
      const blocks = withPrintRules(() => readBlocks(page)), { wordFile } = await import("@/lib/word-file");
      saveFile(`${fileName}.docx`, new Blob([wordFile({ title, footer, created: new Date(), blocks })], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
      setFailed(false);
    } catch (error) { console.error(error); setFailed(true); }
  }
  return <button type="button" className={className} onClick={() => void save()}>{failed ? "Word file failed. Try again" : "Download for Word"}</button>;
}
