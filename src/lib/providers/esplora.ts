/**
 * Bitcoin history from an Esplora-compatible API (mempool.space by default; set BITCOIN_API_URL to use another,
 * e.g. https://blockstream.info/api). Free and keyless.
 *   GET {base}/address/{addr}/txs/chain               newest 25 confirmed transactions
 *   GET {base}/address/{addr}/txs/chain/{last_txid}   the next 25 after that txid
 * Each tx: { txid, fee, status: { confirmed, block_time }, vin: [{ prevout: { scriptpubkey_address, value } }], vout: [{ scriptpubkey_address, value }] }
 * Source: https://github.com/Blockstream/esplora/blob/master/API.md
 */
import { env } from "@/config/env";
import { fetchJson, RateLimiter } from "./http";
import type { BitcoinCursor, BitcoinProvider, BtcTxPayload, FetchPage, RawRow } from "./types";

const limiter = new RateLimiter(3);
const PAGE = 25;

export interface EsploraTx {
  txid: string;
  fee?: number;
  status?: { confirmed?: boolean; block_time?: number };
  vin?: { is_coinbase?: boolean; prevout?: { scriptpubkey_address?: string; value?: number } | null }[];
  vout?: { scriptpubkey_address?: string; value?: number }[];
}

export class EsploraProvider implements BitcoinProvider {
  async fetchPage(address: string, cursor: BitcoinCursor, deadline: number): Promise<FetchPage<BitcoinCursor>> {
    const base = env.bitcoinApiUrl.replace(/\/$/, "");
    const url = `${base}/address/${encodeURIComponent(address)}/txs/chain${cursor.lastSeen ? `/${cursor.lastSeen}` : ""}`;
    const txs = await fetchJson<EsploraTx[]>(url, { limiter, deadline });
    const rows = esploraToRows(txs);
    const last = txs[txs.length - 1]?.txid;
    return { rows, cursor: { lastSeen: last ?? cursor.lastSeen }, done: txs.length < PAGE };
  }
}

/** Satoshi values arrive as JSON integers (safe below 2^53, and all BTC ever is ~2.1e15 sats); keep them as strings. */
export function esploraToRows(txs: EsploraTx[]): RawRow[] {
  return txs
    .filter((t) => t.status?.confirmed && t.status.block_time)
    .map((t) => {
      const payload: BtcTxPayload = {
        txid: t.txid,
        time: t.status!.block_time!,
        fee: String(t.fee ?? 0),
        vin: (t.vin ?? []).map((i) => ({ a: i.prevout?.scriptpubkey_address ?? null, v: String(i.prevout?.value ?? 0) })),
        vout: (t.vout ?? []).map((o) => ({ a: o.scriptpubkey_address ?? null, v: String(o.value ?? 0) })),
      };
      return { chain: "bitcoin", txHash: t.txid, timestamp: new Date(t.status!.block_time! * 1000), payloadKind: "esplora", payload: payload as unknown as Record<string, unknown> };
    });
}
