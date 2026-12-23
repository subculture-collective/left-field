const BODY_READ_DEADLINE_MS = 5_000;

/** Reads a JSON body of at most `most` bytes within five seconds. Throws a RangeError when it is larger, and an Error for anything else. */
export async function readBoundedJson(request: Request, most: number): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("malformed");
  const chunks: Uint8Array[] = [];
  let size = 0;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => {
      void reader.cancel().catch(() => undefined);
      reject(new Error("malformed"));
    }, BODY_READ_DEADLINE_MS);
  });
  try {
    while (true) {
      const next = await Promise.race([reader.read(), deadline]);
      if (next.done) break;
      size += next.value.byteLength;
      if (size > most) {
        // Cancellation is best-effort: a hostile stream must not hold this response open.
        void reader.cancel().catch(() => undefined);
        throw new RangeError("too_large");
      }
      chunks.push(next.value);
    }
  } finally { if (timeout) clearTimeout(timeout); reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
  catch { throw new Error("malformed"); }
}
