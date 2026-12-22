import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CorrectionCallout } from "@/components/report-error";

const correctionsOpen = vi.fn<() => Promise<boolean>>();
vi.mock("@/features/correction-availability", () => ({ correctionsOpen }));
vi.mock("@/components/correction-form", () => ({ CorrectionForm: () => <form aria-label="Correction form" /> }));

const { default: CorrectionsPage } = await import("./page");
const searchParams = Promise.resolve({ release: "rel_test", seat: "seat_test" });
const mail = () => screen.getByRole("link", { name: "info@subcult.tv" }).getAttribute("href");

afterEach(cleanup);

describe("reporting an error", () => {
  it("gives the address, with the seat in the subject, while the form is off", async () => {
    correctionsOpen.mockResolvedValue(false);
    render(await CorrectionsPage({ searchParams }));
    expect(mail()).toBe("mailto:info@subcult.tv?subject=Left%20Field%20correction%3A%20seat_test");
    expect(screen.queryByRole("form")).toBeNull();
    cleanup();
    render(<CorrectionCallout open={false} releaseId="rel_test" seatId="seat_test" seatName="Illinois 8th" />);
    expect(decodeURIComponent(mail()!)).toContain("Left Field correction: Illinois 8th (seat_test)");
    expect(screen.queryByRole("link", { name: "Submit a correction" })).toBeNull();
  });

  it("uses the form when it is on", async () => {
    correctionsOpen.mockResolvedValue(true);
    render(await CorrectionsPage({ searchParams }));
    expect(screen.getByRole("form", { name: "Correction form" })).toBeTruthy();
    cleanup();
    render(<CorrectionCallout open releaseId="rel_test" seatId="seat_test" seatName="Illinois 8th" />);
    expect(screen.getByRole("link", { name: "Submit a correction" }).getAttribute("href")).toBe("/corrections?release=rel_test&seat=seat_test");
    expect(screen.queryByRole("link", { name: "info@subcult.tv" })).toBeNull();
  });
});
