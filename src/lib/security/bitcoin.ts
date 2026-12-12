/**
 * Bitcoin address checks, with checksums, so typos and lookalike strings are caught before we fetch anything.
 *  - Legacy (P2PKH "1...") and P2SH ("3..."): base58check, 25 bytes, version 0x00 or 0x05.
 *  - SegWit v0 ("bc1q..."): bech32. Taproot and later ("bc1p..."): bech32m. BIP-173 / BIP-350.
 * Extended public keys (xpub/ypub/zpub) are recognized so we can explain they aren't supported yet.
 */
import { createHash } from "node:crypto";

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Decode(s: string): Uint8Array | null {
  let n = 0n;
  for (const c of s) {
    const i = B58.indexOf(c);
    if (i < 0) return null;
    n = n * 58n + BigInt(i);
  }
  const bytes: number[] = [];
  while (n > 0n) { bytes.unshift(Number(n % 256n)); n /= 256n; }
  for (const c of s) { if (c !== "1") break; bytes.unshift(0); }
  return Uint8Array.from(bytes);
}

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest();

export function base58CheckOk(s: string): Uint8Array | null {
  const b = base58Decode(s);
  if (!b || b.length < 5) return null;
  const body = b.slice(0, -4);
  const sum = sha256(sha256(body)).subarray(0, 4);
  return sum.every((v, i) => v === b[b.length - 4 + i]) ? body : null;
}

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];

function polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i]!;
  }
  return chk >>> 0;
}

const hrpExpand = (hrp: string) => [...[...hrp].map((c) => c.charCodeAt(0) >> 5), 0, ...[...hrp].map((c) => c.charCodeAt(0) & 31)];

function convertBits(data: number[], from: number, to: number, pad: boolean): number[] | null {
  let acc = 0, bits = 0;
  const out: number[] = [];
  const max = (1 << to) - 1;
  for (const v of data) {
    if (v < 0 || v >> from) return null;
    acc = (acc << from) | v;
    bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & max); }
  }
  if (pad) { if (bits) out.push((acc << (to - bits)) & max); }
  else if (bits >= from || ((acc << (to - bits)) & max)) return null;
  return out;
}

/** Decode a mainnet segwit address. Returns witness version and program, or null. */
export function decodeSegwit(addr: string): { version: number; program: number[] } | null {
  if (addr !== addr.toLowerCase() && addr !== addr.toUpperCase()) return null;
  const a = addr.toLowerCase();
  const pos = a.lastIndexOf("1");
  if (a.slice(0, pos) !== "bc" || a.length > 90 || a.length - pos - 1 < 6) return null;
  const data = [...a.slice(pos + 1)].map((c) => CHARSET.indexOf(c));
  if (data.some((d) => d < 0)) return null;
  const check = polymod([...hrpExpand("bc"), ...data]);
  const version = data[0]!;
  const want = version === 0 ? 1 : 0x2bc830a3;
  if (check !== want) return null;
  const program = convertBits(data.slice(1, -6), 5, 8, false);
  if (!program || program.length < 2 || program.length > 40 || version > 16) return null;
  if (version === 0 && program.length !== 20 && program.length !== 32) return null;
  return { version, program };
}

/** Encode a mainnet segwit address (used to build demo fixtures and tests). */
export function encodeSegwit(version: number, program: Uint8Array): string {
  const data = [version, ...convertBits([...program], 8, 5, true)!];
  const mod = polymod([...hrpExpand("bc"), ...data, 0, 0, 0, 0, 0, 0]) ^ (version === 0 ? 1 : 0x2bc830a3);
  const checksum = [0, 1, 2, 3, 4, 5].map((i) => (mod >> (5 * (5 - i))) & 31);
  return "bc1" + [...data, ...checksum].map((d) => CHARSET[d]).join("");
}

export function isBitcoinAddress(input: string): boolean {
  const v = input.trim();
  if (/^bc1/i.test(v)) return decodeSegwit(v) !== null;
  if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(v)) {
    const body = base58CheckOk(v);
    return Boolean(body && body.length === 21 && (body[0] === 0x00 || body[0] === 0x05));
  }
  return false;
}

/** Normalized form for storage and matching: bech32 lowercased, base58 kept as is (it's case-sensitive). */
export function normalizeBitcoinAddress(input: string): string {
  const v = input.trim();
  return /^bc1/i.test(v) ? v.toLowerCase() : v;
}

/** xpub/ypub/zpub (public, safe) — we recognize them to explain that only single addresses are supported for now. */
export function isExtendedPublicKey(input: string): boolean {
  return /^(xpub|ypub|zpub|Ypub|Zpub)[1-9A-HJ-NP-Za-km-z]{100,112}$/.test(input.trim());
}
