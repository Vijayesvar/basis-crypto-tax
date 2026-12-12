import { describe, expect, it } from "vitest";
import { detectCsvFormat, parseExchangeCsv, type CsvFormat } from "@/lib/ingest/csv";
import { num, parseDate } from "@/lib/ingest/csv/table";

/**
 * Sample files below were written by hand from each exchange's documented column layout.
 * They pin our parsing; they are not real customer exports.
 */
const SAMPLES: Record<Exclude<CsvFormat, "generic" | "coinbase">, string> = {
  kraken: `"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"
"L1","T1","2025-02-03 14:22:00","trade","","currency","ZUSD","spot / main",-2000.0000,3.2000,1000
"L2","T1","2025-02-03 14:22:00","trade","","currency","XETH","spot / main",0.8000000000,0,0.8
"L3","W1","2025-03-01 09:00:00","withdrawal","","currency","XETH","spot / main",-0.5000000000,0.0035,0.2965
"L4","S1","2025-04-01 00:00:00","staking","","currency","DOT.S","earn / bonded",0.1200000000,0,0.12
"L5","E1","2025-04-02 00:00:00","earn","allocation","currency","DOT","earn / bonded",-10,0,0
"L6","D1","2025-01-10 10:00:00","deposit","","currency","ZUSD","spot / main",3000,0,3000
"L7","T2","2025-05-05 12:00:00","trade","","currency","XXBT","spot / main",-0.0100000000,0,0
"L8","T2","2025-05-05 12:00:00","trade","","currency","XETH","spot / main",0.3000000000,0.0001,0.3`,
  gemini: `Date,Time (UTC),Type,Symbol,Specification,Liquidity Indicator,Trading Fee Rate (bps),USD Amount USD,Fee (USD) USD,USD Balance USD,BTC Amount BTC,Fee (BTC) BTC,BTC Balance BTC,Trade ID,Tx Hash,Withdrawal Destination
2025-02-03,14:22:00.123,Buy,BTCUSD,,Taker,35,"($1,000.00)",$3.50,"$9,000.00",0.01 BTC,0.0 BTC,0.01 BTC,123,,
2025-02-04,08:00:00.000,Debit,BTC,Withdrawal (BTC),,,,,,(0.01 BTC),0.0 BTC,0.0 BTC,,abc123,bc1qexampledestination
2025-02-05,08:00:00.000,Credit,USD,Deposit (USD),,,"$500.00",,,,,,,,
2025-02-06,08:00:00.000,Credit,BTC,Earn Interest Payment,,,,,,0.0001 BTC,,0.0001 BTC,,,`,
  robinhood: `Activity Date,Process Date,Settle Date,Instrument,Description,Trans Code,Quantity,Price,Amount
2/3/2025,2/3/2025,2/3/2025,BTC,Bitcoin,Buy,0.01,"$100,000.00","($1,000.00)"
3/3/2025,3/3/2025,3/3/2025,BTC,Bitcoin,Sell,0.005,"$90,000.00",$450.00
3/4/2025,3/4/2025,3/6/2025,AAPL,Apple,Buy,1,$200.00,($200.00)`,
  cryptocom: `Timestamp (UTC),Transaction Description,Currency,Amount,To Currency,To Amount,Native Currency,Native Amount,Native Amount (in USD),Transaction Kind
2025-02-03 14:22:00,Buy ETH,ETH,0.5,,,USD,1500.00,1500.00,crypto_purchase
2025-02-04 10:00:00,ETH -> USDC,ETH,-0.2,USDC,600.00,USD,600.00,600.00,crypto_exchange
2025-02-05 10:00:00,Card Cashback,CRO,12.5,,,USD,1.25,1.25,referral_card_cashback
2025-02-06 10:00:00,Crypto Earn Deposit,USDC,-500,,,USD,500,500,crypto_earn_program_created
2025-02-07 10:00:00,Withdraw ETH,ETH,-0.1,,,USD,300,300,crypto_withdrawal
2025-02-08 10:00:00,Sell BTC,BTC,-0.001,USD,95.00,USD,95.00,95.00,crypto_viban_exchange`,
  binanceus: `User_Id,Time,Category,Operation,Order_Id,Transaction_Id,Primary_Asset,Realized_Amount_For_Primary_Asset,Realized_Amount_For_Primary_Asset_In_USD_Value,Base_Asset,Realized_Amount_For_Base_Asset,Realized_Amount_For_Base_Asset_In_USD_Value,Quote_Asset,Realized_Amount_For_Quote_Asset,Realized_Amount_For_Quote_Asset_In_USD_Value,Fee_Asset,Realized_Amount_For_Fee_Asset,Realized_Amount_For_Fee_Asset_In_USD_Value,Payment_Method,Withdrawal_Method,Additional_Note
1,2025-02-03 14:22:00,Spot Trading,Buy,o1,t1,,,,SOL,10,1500,USD,1500,1500,USD,1.5,1.5,,,
1,2025-02-04 10:00:00,Withdrawal,Crypto Withdrawal,,t2,SOL,5,760,,,,,,,SOL,0.01,1.5,,Wallet,
1,2025-02-05 10:00:00,Staking Rewards,Staking Rewards,,t3,SOL,0.02,3,,,,,,,,,,,,
1,2025-02-06 10:00:00,Deposit,USD Deposit,,t4,USD,1000,1000,,,,,,,,,,ACH,,`,
  cashapp: `Transaction ID,Date,Transaction Type,Currency,Amount,Fee,Net Amount,Asset Type,Asset Price,Asset Amount,Status,Notes,Name of sender/receiver,Account
a1,2025-02-03 09:22:00 EST,Bitcoin Buy,USD,-$100.00,-$1.50,-$101.50,BTC,"$95,000.00",0.00105263,COMPLETE,,,Cash
a2,2025-02-04 10:00:00 EST,Bitcoin Withdrawal,USD,$0.00,$0.00,$0.00,BTC,"$95,000.00",0.001,COMPLETE,,,Cash
a3,2025-02-05 10:00:00 EST,Cash Card Debit,USD,-$5.00,$0.00,-$5.00,,,,COMPLETE,Coffee,,Cash
a4,2025-02-06 10:00:00 EST,Bitcoin Sale,USD,$50.00,-$0.80,$49.20,BTC,"$96,000.00",0.00052,FAILED,,,Cash`,
  bitstamp: `Type,Datetime,Account,Amount,Value,Rate,Fee,Sub Type
Market,"Feb. 03, 2025, 02:22 PM",Main Account,0.50000000 BTC,50000.00 USD,100000.00 USD,25.00 USD,Buy
Withdrawal,"Feb. 04, 2025, 09:00 AM",Main Account,0.20000000 BTC,,,0.00010000 BTC,
Deposit,"Feb. 01, 2025, 09:00 AM",Main Account,60000.00 USD,,,,`,
  uphold: `Date,Destination,Destination Amount,Destination Currency,Fee Amount,Fee Currency,Id,Origin,Origin Amount,Origin Currency,Status,Type
Mon Feb 03 2025 14:22:00 GMT+0000,uphold,0.01,BTC,,,u1,uphold,1000,USD,completed,transfer
Tue Feb 04 2025 10:00:00 GMT+0000,bitcoin,0.005,BTC,0.0001,BTC,u2,uphold,0.0051,BTC,completed,out
Wed Feb 05 2025 10:00:00 GMT+0000,uphold,500,USD,,,u3,bank,500,USD,completed,in`,
};

describe("exchange CSV auto-detect", () => {
  for (const [f, text] of Object.entries(SAMPLES)) {
    it(`recognizes ${f}`, () => expect(detectCsvFormat(text)).toBe(f));
  }
  it("returns null for an unknown layout", () => expect(detectCsvFormat("foo,bar\n1,2")).toBeNull());
  it("explains what's supported when auto-detect fails", () => expect(() => parseExchangeCsv("foo,bar\n1,2", "auto")).toThrow(/Kraken/));
});

describe("Kraken ledger", () => {
  const r = parseExchangeCsv(SAMPLES.kraken, "kraken");
  it("pairs trade rows by refid and maps Kraken codes", () => {
    const buy = r.rows.find((x) => x.type === "buy")!;
    expect(buy).toMatchObject({ asset: "ETH", amount: "0.8", quoteAsset: "USD", quoteAmount: "2000", feeAsset: "USD", feeAmount: "3.2" });
    const trade = r.rows.find((x) => x.type === "trade")!;
    expect(trade).toMatchObject({ asset: "ETH", amount: "0.3", quoteAsset: "BTC", quoteAmount: "0.01", feeAsset: "ETH", feeAmount: "0.0001" });
  });
  it("reads withdrawals with their fee, staking as income, and skips internal and cash rows", () => {
    expect(r.rows.find((x) => x.type === "withdrawal")).toMatchObject({ asset: "ETH", amount: "0.5", feeAmount: "0.0035" });
    expect(r.rows.find((x) => x.type === "income")).toMatchObject({ asset: "DOT", amount: "0.12", subtype: "staking" });
    expect(r.skipped["earn / allocation"]).toBe(1);
    expect(r.skipped["deposit (cash)"]).toBe(1);
    expect(r.rows.map((x) => x.index)).toEqual(r.rows.map((_, i) => i));
  });
});

describe("Gemini", () => {
  const r = parseExchangeCsv(SAMPLES.gemini, "gemini");
  it("reads per-asset columns, parentheses as negatives and the fee column", () => {
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "BTC", amount: "0.01", quoteAsset: "USD", quoteAmount: "1000", feeAsset: "USD", feeAmount: "3.5" });
    expect(r.rows[0]!.timestamp).toBe("2025-02-03T14:22:00.123Z");
  });
  it("debits are withdrawals with hash, interest credits are income, cash is skipped", () => {
    expect(r.rows[1]).toMatchObject({ type: "withdrawal", asset: "BTC", amount: "0.01", txHash: "abc123" });
    expect(r.rows[2]).toMatchObject({ type: "income", asset: "BTC", amount: "0.0001" });
    expect(r.skipped["credit (cash)"]).toBe(1);
  });
});

describe("Robinhood", () => {
  const r = parseExchangeCsv(SAMPLES.robinhood, "robinhood");
  it("reads crypto buys and sells with USD amounts and skips stocks", () => {
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "BTC", amount: "0.01", quoteAsset: "USD", quoteAmount: "1000" });
    expect(r.rows[1]).toMatchObject({ type: "sell", asset: "BTC", amount: "0.005", quoteAmount: "450" });
    expect(Object.keys(r.skipped)[0]).toMatch(/AAPL/);
  });
});

describe("Crypto.com App", () => {
  const r = parseExchangeCsv(SAMPLES.cryptocom, "cryptocom");
  it("maps purchases, conversions, cashback, withdrawals and sells", () => {
    expect(r.rows.map((x) => x.type)).toEqual(["buy", "trade", "income", "withdrawal", "sell"]);
    expect(r.rows[0]).toMatchObject({ asset: "ETH", amount: "0.5", quoteAsset: "USD", quoteAmount: "1500" });
    expect(r.rows[1]).toMatchObject({ asset: "USDC", amount: "600", quoteAsset: "ETH", quoteAmount: "0.2" });
    expect(r.rows[4]).toMatchObject({ asset: "BTC", amount: "0.001", quoteAsset: "USD", quoteAmount: "95" });
    expect(r.skipped.crypto_earn_program_created).toBe(1);
  });
});

describe("Binance.US", () => {
  const r = parseExchangeCsv(SAMPLES.binanceus, "binanceus");
  it("maps spot trades, withdrawals with fee and staking rewards", () => {
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "SOL", amount: "10", quoteAsset: "USD", quoteAmount: "1500", feeAsset: "USD", feeAmount: "1.5" });
    expect(r.rows[1]).toMatchObject({ type: "withdrawal", asset: "SOL", amount: "5", feeAsset: "SOL", feeAmount: "0.01" });
    expect(r.rows[2]).toMatchObject({ type: "income", asset: "SOL", amount: "0.02", subtype: "staking" });
    expect(r.rows).toHaveLength(3);
  });
});

describe("Cash App", () => {
  const r = parseExchangeCsv(SAMPLES.cashapp, "cashapp");
  it("reads bitcoin rows in US Eastern time and skips cash and failed rows", () => {
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "BTC", amount: "0.00105263", quoteAmount: "100", feeAmount: "1.5" });
    expect(r.rows[0]!.timestamp).toBe("2025-02-03T14:22:00.000Z");
    expect(r.rows[1]).toMatchObject({ type: "withdrawal", amount: "0.001" });
    expect(r.skipped["bitcoin sale (failed)"]).toBe(1);
  });
});

describe("Bitstamp", () => {
  const r = parseExchangeCsv(SAMPLES.bitstamp, "bitstamp");
  it("reads amounts with units inside the cell and the classic date format", () => {
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "BTC", amount: "0.5", quoteAsset: "USD", quoteAmount: "50000", feeAsset: "USD", feeAmount: "25" });
    expect(r.rows[0]!.timestamp).toBe("2025-02-03T14:22:00.000Z");
    expect(r.rows[1]).toMatchObject({ type: "withdrawal", asset: "BTC", amount: "0.2", feeAsset: "BTC", feeAmount: "0.0001" });
    expect(r.rows).toHaveLength(2);
  });
});

describe("Uphold", () => {
  const r = parseExchangeCsv(SAMPLES.uphold, "uphold");
  it("treats a USD to BTC transfer as a buy and an out as a withdrawal", () => {
    expect(r.rows[0]).toMatchObject({ type: "buy", asset: "BTC", amount: "0.01", quoteAsset: "USD", quoteAmount: "1000" });
    expect(r.rows[1]).toMatchObject({ type: "withdrawal", asset: "BTC", amount: "0.005", feeAmount: "0.0001" });
    expect(r.rows).toHaveLength(2);
  });
});

describe("loose number and date reading", () => {
  it("numbers", () => {
    expect(num("($1,000.50)")).toBe("-1000.5");
    expect(num("0.5 BTC")).toBe("0.5");
    expect(num("USD 12")).toBe("12");
    expect(num("1.2e-5")).toBe("0.000012");
    expect(num("")).toBeNull();
    expect(num("n/a")).toBeNull();
  });
  it("dates", () => {
    expect(parseDate("2025-07-01 12:00:00 PDT")!.toISOString()).toBe("2025-07-01T19:00:00.000Z");
    expect(parseDate("Jan. 5, 2025, 12:05 AM")!.toISOString()).toBe("2025-01-05T00:05:00.000Z");
    expect(parseDate("12/31/2025")!.toISOString()).toBe("2025-12-31T00:00:00.000Z");
    expect(parseDate("2025-03-01T10:00:00+02:00")!.toISOString()).toBe("2025-03-01T08:00:00.000Z");
    expect(parseDate("not a date")).toBeNull();
  });
});
