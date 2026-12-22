import { isIP } from "node:net";

/** One IP address in its canonical text form, or undefined for a list, padding or anything that is not an address. */
export function canonicalClientIp(value: string | null): string | undefined {
  if (!value || value.trim() !== value || value.includes(",") || isIP(value) === 0) return undefined;
  try {
    return new URL(isIP(value) === 6 ? `http://[${value}]/` : `http://${value}/`).hostname.replace(/^\[|\]$/g, "");
  } catch { return undefined; }
}

/**
 * The visitor a rate limit counts: an IPv4 address, or the /64 an IPv6 address is in. A home or phone is given a
 * whole /64, so counting single addresses would let one visitor start afresh as often as they like.
 */
export function rateLimitSubject(canonicalIp: string): string {
  if (isIP(canonicalIp) !== 6) return canonicalIp;
  const [head = "", tail] = canonicalIp.split("::");
  const left = head.split(":").filter(Boolean), right = (tail ?? "").split(":").filter(Boolean);
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill("0"), ...right];
  // ::ffff:a.b.c.d is an IPv4 visitor; its /64 would hold every IPv4 address at once.
  if (groups.slice(0, 5).every((group) => group === "0") && groups[5] === "ffff") {
    return groups.slice(6).flatMap((group) => { const value = parseInt(group, 16); return [value >> 8, value & 255]; }).join(".");
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}
