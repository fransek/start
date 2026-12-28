import { describe, expect, it } from "vitest";
import { clientAddressFromRequest } from "./client-address";

const addressFor = (forwarded?: string) =>
  clientAddressFromRequest(
    new Request("http://localhost", {
      headers: forwarded === undefined ? {} : { "x-forwarded-for": forwarded },
    }),
  );

describe("clientAddressFromRequest", () => {
  it("is the forwarded address", () => {
    expect(addressFor("203.0.113.7")).toBe("203.0.113.7");
  });

  it.each([
    ["no header", undefined],
    ["an empty header", ""],
    ["something other than an address", "unknown"],
    [
      "a chain, whose first entry the client may have written",
      "1.1.1.1, 2.2.2.2",
    ],
  ])("trusts nothing given %s", (_, forwarded) => {
    expect(addressFor(forwarded)).toBeUndefined();
  });

  it.each([
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:DB8:1:2::1", "2001:db8:1:2::/64"],
    ["2001:0db8:0001:0002::", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["fe80::1%eth0", "fe80:0:0:0::/64"],
  ])("cuts %s to its /64", (forwarded, expected) => {
    expect(addressFor(forwarded)).toBe(expected);
  });

  it("reads an IPv4 address written as IPv6 as itself", () => {
    expect(addressFor("::ffff:203.0.113.7")).toBe("203.0.113.7");
  });
});
