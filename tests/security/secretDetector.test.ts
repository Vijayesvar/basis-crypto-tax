import { describe, expect, it } from "vitest";
import { csvContainsSecret, detectAddressKind, looksLikeSecret } from "@/lib/security/secretDetector";

describe("secret detector (BUILD_SPEC 18.4)", () => {
  it("rejects a 12-word BIP-39 phrase", () => {
    expect(looksLikeSecret("legal winner thank year wave sausage worth useful legal winner thank yellow")).toBe(true);
  });
  it("rejects a 24-word BIP-39 phrase", () => {
    const p = "abandon ".repeat(23) + "art";
    expect(looksLikeSecret(p)).toBe(true);
  });
  it("accepts a normal sentence", () => {
    expect(looksLikeSecret("I moved some coins to my hardware wallet last spring before the trip")).toBe(false);
  });
  it("accepts EVM and Solana addresses", () => {
    expect(looksLikeSecret("0xd8da6bf26964af9d7eed9e03e53415d37aa96045")).toBe(false);
    expect(looksLikeSecret("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4")).toBe(false);
    expect(detectAddressKind("0xd8da6bf26964af9d7eed9e03e53415d37aa96045")).toBe("evm");
    expect(detectAddressKind("JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4")).toBe("solana");
  });
  it("rejects a 64-hex private key with and without 0x", () => {
    const k = "4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318";
    expect(looksLikeSecret(k)).toBe(true);
    expect(looksLikeSecret("0x" + k)).toBe(true);
  });
  it("allows 64-hex in a tx hash context", () => {
    expect(looksLikeSecret("0x" + "ab".repeat(32), "tx_hash")).toBe(false);
  });
  it("rejects an 88-char base58 Solana secret key", () => {
    expect(looksLikeSecret("5".repeat(44) + "K".repeat(44))).toBe(true);
  });
  it("scans CSV cells but allows tx hash columns", () => {
    expect(csvContainsSecret([{ tx_hash: "0x" + "ab".repeat(32), note: "" }])).toBe(false);
    expect(csvContainsSecret([{ tx_hash: "", note: "0x" + "ab".repeat(32) }])).toBe(true);
  });
});
