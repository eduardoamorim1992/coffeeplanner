import { lookup } from "node:dns/promises";
import net from "node:net";

/**
 * Proteção contra SSRF: garante que uma URL externa não aponte para a rede
 * interna (localhost, IPs privados, metadados de nuvem etc.).
 */

function ipv4ToInt(ip: string): number {
  return ip
    .split(".")
    .reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inCidr4(ip: string, base: string, bits: number): boolean {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "esta" rede
  ["10.0.0.0", 8], // privada
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local / metadados de nuvem
  ["172.16.0.0", 12], // privada
  ["192.0.0.0", 24], // IETF
  ["192.168.0.0", 16], // privada
  ["198.18.0.0", 15], // benchmark
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reservada / broadcast
];

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return BLOCKED_V4.some(([base, bits]) => inCidr4(ip, base, bits));
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    // IPv4 mapeado em IPv6 (::ffff:10.0.0.1)
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]);
    if (lower === "::" || lower === "::1") return true;
    if (/^f[cd]/.test(lower)) return true; // fc00::/7 (ULA)
    if (/^fe[89ab]/.test(lower)) return true; // fe80::/10 (link-local)
    if (/^ff/.test(lower)) return true; // multicast
    return false;
  }
  return true; // formato desconhecido: bloqueia
}

/**
 * Valida protocolo e resolve o DNS do host; lança erro se algum
 * endereço resolvido for interno.
 */
export async function assertPublicHttpUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Somente http(s).");
  }
  if (url.username || url.password) {
    throw new Error("URL com credenciais não é permitida.");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("URL não permitida.");
  }

  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true });

  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error("URL não permitida.");
  }
}
