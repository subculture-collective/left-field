import { describe, expect, it } from "vitest";
import { canonicalClientIp, rateLimitSubject } from "./client-ip";

const subject = (value: string) => rateLimitSubject(canonicalClientIp(value)!);

describe("client IP", () => {
  it("accepts exactly one address", () => {
    expect(canonicalClientIp("2001:0DB8::1")).toBe("2001:db8::1");
    expect(canonicalClientIp("203.0.113.1")).toBe("203.0.113.1");
    for (const value of [null, "", " 203.0.113.1", "203.0.113.1, 203.0.113.2", "not-an-ip", "fe80::1%eth0"]) expect(canonicalClientIp(value)).toBeUndefined();
  });

  it("counts every address in one IPv6 /64 as one visitor", () => {
    expect(subject("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(subject("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(subject("2001:db8:1:2::1"));
    expect(subject("2001:db8:1:3::1")).not.toBe(subject("2001:db8:1:2::1"));
    expect(subject("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(subject("2001:db8:0:0:1::")).toBe(subject("2001:db8::1"));
  });

  it("keeps IPv4 addresses apart, also when written as IPv6", () => {
    expect(subject("203.0.113.1")).toBe("203.0.113.1");
    expect(subject("::ffff:203.0.113.1")).toBe("203.0.113.1");
    expect(subject("::ffff:203.0.113.2")).not.toBe(subject("::ffff:203.0.113.1"));
  });
});
