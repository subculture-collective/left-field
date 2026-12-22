import { describe, expect, it, vi } from "vitest";
import { addressMaintenancePoolConfig, deleteExpiredAddressRecords, parseAddressMaintenanceArguments } from "./maintain-address-admission";

describe("address maintenance CLI", () => {
  it("accepts only the cleanup operation and the maintenance connection", () => {
    expect(() => parseAddressMaintenanceArguments(["cleanup"])).not.toThrow();
    expect(() => parseAddressMaintenanceArguments(["cleanup", "--force"])).toThrow("Require cleanup operation");
    expect(() => addressMaintenancePoolConfig({ ADDRESS_DATABASE_URL: "postgresql://lookup@db/app" })).toThrow("ADDRESS_MAINTENANCE_DATABASE_URL is required");
    expect(addressMaintenancePoolConfig({ ADDRESS_MAINTENANCE_DATABASE_URL: "postgresql://maintenance@db/app" })).toMatchObject({ max: 1 });
  });

  it("deletes until a batch finds nothing expired, and reports the total", async () => {
    const batches = [{ quotaBucketsDeleted: 1_000, canaryNoncesDeleted: 1_000 }, { quotaBucketsDeleted: 0, canaryNoncesDeleted: 12 }, { quotaBucketsDeleted: 0, canaryNoncesDeleted: 0 }];
    const cleanup = vi.fn(async () => batches.shift()!);
    await expect(deleteExpiredAddressRecords({ cleanup })).resolves.toEqual({ quotaBucketsDeleted: 1_000, canaryNoncesDeleted: 1_012 });
    expect(cleanup).toHaveBeenCalledTimes(3);
  });

  it("rejects a malformed result instead of looping on it", async () => {
    await expect(deleteExpiredAddressRecords({ cleanup: async () => ({ quotaBucketsDeleted: -1, canaryNoncesDeleted: 1 }) })).rejects.toThrow("Invalid address maintenance result");
  });
});
