import { isIP } from "node:net";
import { getRequestContext } from "../request/context";

const IPV4_MAPPED = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/;

function normalizeIPv6(address: string) {
  // The URL parser writes every spelling of an address the same way, with an
  // embedded IPv4 address in hex. A zone id is local to a machine, and it
  // rejects one.
  const canonical = new URL(`http://[${address.replace(/%.*$/, "")}]`).hostname
    .slice(1, -1)
    .toLowerCase();

  const mapped = IPV4_MAPPED.exec(canonical);
  if (mapped) {
    return mapped
      .slice(1)
      .map((group) => parseInt(group, 16))
      .flatMap((group) => [group >> 8, group & 0xff])
      .join(".");
  }

  const [head, tail] = canonical
    .split("::")
    .map((half) => (half ? half.split(":") : []));
  const groups = [
    ...head,
    // `tail` is undefined without a `::`, where nothing was left out.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    ...Array<string>(8 - head.length - (tail?.length ?? 0)).fill("0"),
  ];
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/**
 * The address a request came from, or `undefined` where none can be trusted.
 * An IPv6 address is cut to its /64, since one subscriber usually holds all of
 * it and could take a new address for every request.
 *
 * Reads `x-forwarded-for` by Better Auth's rule: only when it holds a single
 * address. Vercel overwrites the header, but most proxies append to it, and
 * then the first entry is whatever the client wrote.
 *
 * Derives the request context's `clientAddress`; read it through
 * `getClientAddress`.
 */
export function clientAddressFromRequest(request: Request) {
  const address = request.headers.get("x-forwarded-for")?.trim() ?? "";
  switch (isIP(address)) {
    case 4:
      return address;
    case 6:
      return normalizeIPv6(address);
    default:
      return undefined;
  }
}

/**
 * The visitor's address, for counting by it; see `clientAddressFromRequest`.
 * During SSR it is the page request's, also in a controller the page calls.
 * `undefined` outside a request, and where no address can be trusted.
 */
export function getClientAddress() {
  return getRequestContext()?.clientAddress();
}
