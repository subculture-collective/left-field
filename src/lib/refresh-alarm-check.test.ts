import { expect, it } from "vitest";

// Throwaway branch only: proves that a failed refresh is visible and reported.
it("fails on purpose", () => expect("refresh alarm test").toBe("reported"));
