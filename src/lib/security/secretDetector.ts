import { wordlist } from "@scure/bip39/wordlists/english.js";
import { isBitcoinAddress } from "./bitcoin";

const WORDS = new Set(wordlist);
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

export const SECRET_MESSAGE = "That looks like a private key or seed phrase. Never share it with anyone, including us. Paste a public address instead.";

export type SecretContext = "address" | "tx_hash" | "free_text";

/**
 * Returns true when the input looks like a seed phrase or private key.
 * - 12/15/18/21/24 words where most are in the BIP-39 English wordlist
 * - a 64-hex string (with or without 0x), unless it sits in a tx-hash context
 * - a base58 string of length 87 or 88 (Solana secret key)
 * - a Bitcoin WIF private key (51 chars starting with 5, or 52 starting with K or L)
 * - an extended private key (xprv, yprv, zprv, tprv and friends)
 * Never log the value passed in.
 */
export function looksLikeSecret(input: string, context: SecretContext = "address"): boolean {
  const text = input.trim();
  if (!text) return false;

  const words = text.toLowerCase().split(/[\s,]+/).filter(Boolean);
  if ([12, 15, 18, 21, 24].includes(words.length)) {
    const hits = words.filter((w) => WORDS.has(w)).length;
    if (hits / words.length >= 0.75) return true;
  }

  for (const token of text.split(/[\s,;]+/)) {
    const hex = token.startsWith("0x") || token.startsWith("0X") ? token.slice(2) : token;
    if (/^[0-9a-fA-F]{64}$/.test(hex) && context !== "tx_hash") return true;
    if ((token.length === 87 || token.length === 88) && BASE58.test(token)) return true;
    if (/^5[1-9A-HJ-NP-Za-km-z]{50}$/.test(token) || /^[KL][1-9A-HJ-NP-Za-km-z]{51}$/.test(token)) return true;
    if (/^[xyzYZtuv]prv[1-9A-HJ-NP-Za-km-z]{100,112}$/.test(token)) return true;
  }
  return false;
}

/** Scan every cell of a parsed CSV. Hex in a tx hash column is allowed. */
export function csvContainsSecret(rows: Record<string, string>[]): boolean {
  for (const row of rows) {
    for (const [col, val] of Object.entries(row)) {
      if (!val) continue;
      const ctx: SecretContext = /hash|txid|transaction id/i.test(col) ? "tx_hash" : "free_text";
      if (looksLikeSecret(String(val), ctx)) return true;
    }
  }
  return false;
}

export function detectAddressKind(input: string): "evm" | "solana" | "bitcoin" | null {
  const v = input.trim();
  if (/^0x[a-fA-F0-9]{40}$/.test(v)) return "evm";
  // Checked before Solana: a legacy Bitcoin address is also valid base58 of Solana-like length.
  if (isBitcoinAddress(v)) return "bitcoin";
  if (v.length >= 32 && v.length <= 44 && BASE58.test(v)) return "solana";
  return null;
}
