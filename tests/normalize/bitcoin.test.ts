import { describe, expect, it } from "vitest";
import { esploraToRows, type EsploraTx } from "@/lib/providers/esplora";
import { normalizeBitcoin } from "@/lib/normalize/bitcoin";
import { ownKey, type OwnMap } from "@/lib/normalize/types";
import { decodeSegwit, isBitcoinAddress, isExtendedPublicKey, normalizeBitcoinAddress } from "@/lib/security/bitcoin";
import { detectAddressKind, looksLikeSecret } from "@/lib/security/secretDetector";

const A = "bc1qvfshx6tnv3jk6mmrdakxgum5daexzem9cv7eq6";
const B = "1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa";
const EXT = "bc1qexternal";
const own: OwnMap = new Map([[ownKey("bitcoin", A), "srcA"], [ownKey("bitcoin", B), "srcB"]]);
const tx = (txid: string, vin: [string, number][], vout: [string, number][], fee: number, confirmed = true): EsploraTx => ({
  txid, fee, status: { confirmed, block_time: 1740000000 },
  vin: vin.map(([a, v]) => ({ prevout: { scriptpubkey_address: a, value: v } })),
  vout: vout.map(([a, v]) => ({ scriptpubkey_address: a, value: v })),
});

describe("Bitcoin addresses", () => {
  it("accepts valid legacy, P2SH, segwit and taproot addresses and rejects bad checksums", () => {
    expect(isBitcoinAddress(B)).toBe(true);
    expect(isBitcoinAddress("3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy")).toBe(true);
    expect(isBitcoinAddress("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq")).toBe(true);
    expect(isBitcoinAddress("bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297")).toBe(true);
    expect(isBitcoinAddress("1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNb")).toBe(false);
    expect(isBitcoinAddress("bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdx")).toBe(false);
    expect(decodeSegwit(A)!.program).toHaveLength(20);
  });
  it("detects Bitcoin before Solana, normalizes bech32 case, and recognizes xpubs", () => {
    expect(detectAddressKind(B)).toBe("bitcoin");
    expect(detectAddressKind(A.toUpperCase())).toBe("bitcoin");
    expect(detectAddressKind("PhantomDemoWa11et1111111111111111111111111")).toBe("solana");
    expect(normalizeBitcoinAddress(A.toUpperCase())).toBe(A);
    expect(isExtendedPublicKey("xpub6CUGRUonZSQ4TWtTMmzXdrXDtypWKiKrhko4egpiMZbpiaQL2jkwSB1icqYh2cfDfVxdx4df189oLKnC5fSwqPfgyP3hooxujYzAu3fDVmz")).toBe(true);
  });
  it("treats WIF private keys and extended private keys as secrets", () => {
    expect(looksLikeSecret("5HueCGU8rMjxEXxiPuD5BDku4MkFqeZyd4dZ1jvhTVqvbTLvyTJ")).toBe(true);
    expect(looksLikeSecret("KwdMAjGmerYanjeui5SHS7JkmpZvVipYvB2LJGU1ZxJwYvP98617")).toBe(true);
    expect(looksLikeSecret("xprv9s21ZrQH143K3QTDL4LXw2F7HEK3wJUD2nW2nRk4stbPy6cq3jPPqjiChkVvvNKmPGJxWUtg6LnF5kejMRNNU3TGtRBeJgk33yuGBxrMPHi")).toBe(true);
    expect(looksLikeSecret(B)).toBe(false);
    expect(looksLikeSecret(A)).toBe(false);
  });
});

describe("Bitcoin normalizer", () => {
  it("skips unconfirmed transactions", () => {
    expect(esploraToRows([tx("u", [[EXT, 10]], [[A, 9]], 1, false)])).toHaveLength(0);
  });
  it("a receive is an inbound movement from the first external input", () => {
    const [t] = normalizeBitcoin(esploraToRows([tx("r", [[EXT, 200000000]], [[A, 50000000], [EXT, 149990000]], 10000)]), own);
    expect(t!.movements).toEqual([expect.objectContaining({ sourceId: "srcA", direction: "in", amount: "0.5", counterparty: EXT, decimals: 8 })]);
    expect(t!.feeAmount).toBeNull();
  });
  it("a send splits our fee out of the outflow and ignores change back to us", () => {
    const [t] = normalizeBitcoin(esploraToRows([tx("s", [[A, 100000000]], [[EXT, 70000000], [A, 29990000]], 10000)]), own);
    expect(t!.movements).toEqual([expect.objectContaining({ sourceId: "srcA", direction: "out", amount: "0.7", counterparty: EXT })]);
    expect(t).toMatchObject({ feeAmount: "0.0001", feeAsset: "native:bitcoin", feePaidBySourceId: "srcA" });
  });
  it("a move between two own addresses is one out and one in, pointing at each other", () => {
    const [t] = normalizeBitcoin(esploraToRows([tx("m", [[A, 100000000]], [[B, 99990000]], 10000)]), own);
    expect(t!.movements).toEqual([
      expect.objectContaining({ sourceId: "srcA", direction: "out", amount: "0.9999", counterparty: B }),
      expect.objectContaining({ sourceId: "srcB", direction: "in", amount: "0.9999", counterparty: A }),
    ]);
  });
  it("dedupes a transaction seen from two own addresses", () => {
    const rows = esploraToRows([tx("m", [[A, 100000000]], [[B, 99990000]], 10000)]);
    expect(normalizeBitcoin([...rows, ...rows], own)).toHaveLength(1);
  });
});
