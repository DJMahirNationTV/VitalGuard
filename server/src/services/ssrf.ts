import dns from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";

const blocked = new BlockList();
blocked.addSubnet("0.0.0.0", 8);
blocked.addSubnet("10.0.0.0", 8);
blocked.addSubnet("100.64.0.0", 10);
blocked.addSubnet("127.0.0.0", 8);
blocked.addSubnet("169.254.0.0", 16);
blocked.addSubnet("172.16.0.0", 12);
blocked.addSubnet("192.0.0.0", 24);
blocked.addSubnet("192.0.2.0", 24);
blocked.addSubnet("192.88.99.0", 24);
blocked.addSubnet("192.168.0.0", 16);
blocked.addSubnet("198.18.0.0", 15);
blocked.addSubnet("198.51.100.0", 24);
blocked.addSubnet("203.0.113.0", 24);
blocked.addSubnet("224.0.0.0", 3);
blocked.addSubnet("2001::", 23, "ipv6");
blocked.addSubnet("2001:db8::", 32, "ipv6");
blocked.addSubnet("2002::", 16, "ipv6");
blocked.addSubnet("3fff::", 20, "ipv6");

const globalIpv6 = new BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

export interface ScanTarget {
  url: URL;
  hostname: string;
  addresses: LookupAddress[];
}

function isPublicAddress({ address, family }: LookupAddress) {
  if (family === 4) return !blocked.check(address);
  return family === 6 && globalIpv6.check(address, "ipv6") && !blocked.check(address, "ipv6");
}

export async function getScanTarget(rawUrl: string): Promise<ScanTarget> {
  const withProtocol = /^[a-z][a-z\d+.-]*:\/\//i.test(rawUrl)
    ? rawUrl
    : `https://${rawUrl}`;

  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    throw new Error("Ungültige URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Nur http:// und https:// sind erlaubt.");
  }

  if (url.username || url.password) {
    throw new Error("URLs mit Zugangsdaten sind nicht erlaubt.");
  }

  const dnsName = url.hostname.replace(/^\[|\]$/g, "");
  const hostname = dnsName.replace(/\.$/, "");
  if (hostname === "localhost" || /\.(localhost|local|internal)$/i.test(hostname)) {
    throw new Error("Lokale oder interne Ziele dürfen nicht gescannt werden.");
  }

  const family = isIP(hostname);
  let addresses: LookupAddress[];
  try {
    addresses = family ? [{ address: hostname, family }] : await dns.lookup(dnsName, { all: true });
  } catch {
    throw new Error("Domain konnte nicht aufgelöst werden.");
  }

  if (!addresses.length || !addresses.every(isPublicAddress)) {
    throw new Error("Ziel zeigt auf eine private oder reservierte IP-Adresse.");
  }

  return { url, hostname, addresses };
}

export function targetLookup(target: ScanTarget): LookupFunction {
  // Use only the DNS answers we already checked when opening the connection.
  return (_hostname, options, callback) => {
    const addresses = options.family
      ? target.addresses.filter(({ family }) => family === options.family)
      : target.addresses;
    const [first] = addresses;

    if (!first) {
      callback(new Error("Keine passende IP-Adresse gefunden."), "");
    } else if (options.all) {
      callback(null, addresses);
    } else {
      callback(null, first.address, first.family);
    }
  };
}
