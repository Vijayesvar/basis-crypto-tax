"""
Generates the Demo Mode dataset in fixtures/ (Section 17 of the build spec).
Fictional user: MetaMask on Ethereum + Base, Ledger on Ethereum, Phantom on Solana, a Bitcoin cold-storage address,
a Coinbase CSV and the Coinbase Form 1099-DA for the year.
All wallet addresses below are made-up patterns. Contract addresses are the real, verified ones
from src/lib/classify/registry.ts and src/config/assets.ts.

Run: python scripts/make_demo_fixtures.py
"""
import json
import os
from datetime import datetime, timezone

ROOT = os.path.join(os.path.dirname(__file__), "..", "fixtures")

METAMASK = "0xa11ce0000000000000000000000000000000000a"
LEDGER = "0x1ed9e20000000000000000000000000000000002"
STRANGER = "0xb0b0000000000000000000000000000000000003"
CB_HOT = "0xc0ffee0000000000000000000000000000000004"
RELAYER = "0xa0c0055000000000000000000000000000000005"
BASE_DEX = "0xdecafe0000000000000000000000000000000006"
BASED_TOKEN = "0xb45ed00000000000000000000000000000000007"
SPAM_TOKEN = "0x5bad000000000000000000000000000000000008"
SPAMMER = "0x5bad000000000000000000000000000000000009"
DROPPER = "0xd40b000000000000000000000000000000000010"

PHANTOM = "PhantomDemoWa11et1111111111111111111111111"
CB_SOL = "CoinbaseHotWa11et11111111111111111111111111"
JUP_POOL = "JupPoo1DemoAccount11111111111111111111111111"
BONK_SENDER = "BonkishSender11111111111111111111111111111"
BONK_MINT = "BonkishDemoMint1111111111111111111111111111"

# A valid bech32 address whose witness program is the ASCII text "basisdemocoldstorage" (made up, holds nothing).
COLD_BTC = "bc1qvfshx6tnv3jk6mmrdakxgum5daexzem9cv7eq6"
CB_BTC = "bc1qcoinbasedemohotwallet0000000000000000"

UNI_ROUTER = "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad"
ACROSS = "0x5c7bcd6e7de5423a257d81b442095a1a6ced35c5"
WETH = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2"
STETH = "0xae7ab96520de3a18e5e111b5eaab095312d7fe84"
USDC_ETH = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48"
USDC_BASE = "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913"
USDC_SOL = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
JUPITER = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4"
ZERO = "0x0000000000000000000000000000000000000000"


def ts(s):
    return int(datetime.strptime(s, "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp())


def h(n):
    return "0x" + ("de" + format(n, "04x")).ljust(64, "0")


def wei(eth):
    # eth given as a decimal string
    whole, _, frac = eth.partition(".")
    frac = (frac + "0" * 18)[:18]
    return str(int(whole) * 10**18 + int(frac or "0"))


def units(amount, decimals):
    whole, _, frac = amount.partition(".")
    frac = (frac + "0" * decimals)[:decimals]
    return str(int(whole) * 10**decimals + int(frac or "0"))


block = [21000000]


def normal(hash_, t, frm, to, value_eth, gas_used, gwei, input_="0x", fn=""):
    block[0] += 1000
    return {
        "blockNumber": str(block[0]), "timeStamp": str(ts(t)), "hash": hash_, "from": frm, "to": to,
        "value": wei(value_eth), "gas": "300000", "gasPrice": str(gwei * 10**9), "gasUsed": str(gas_used),
        "isError": "0", "txreceipt_status": "1", "input": input_, "methodId": input_[:10] if len(input_) >= 10 else "0x",
        "functionName": fn, "contractAddress": "",
    }


def token(hash_, t, frm, to, contract, amount, decimals, symbol, name, log_index):
    return {
        "blockNumber": str(block[0]), "timeStamp": str(ts(t)), "hash": hash_, "from": frm, "to": to,
        "value": units(amount, decimals), "contractAddress": contract, "tokenName": name, "tokenSymbol": symbol,
        "tokenDecimal": str(decimals), "logIndex": str(log_index),
    }


def internal(hash_, t, frm, to, value_eth, trace="0"):
    return {"blockNumber": str(block[0]), "timeStamp": str(ts(t)), "hash": hash_, "from": frm, "to": to, "value": wei(value_eth), "isError": "0", "traceId": trace}


eth_mm = {"normal": [], "token": [], "internal": []}
eth_ledger = {"normal": [], "token": [], "internal": []}
base_mm = {"normal": [], "token": [], "internal": []}

# 1. Coinbase withdrawal arrives in MetaMask (matched to the CSV Send row)
eth_mm["normal"].append(normal(h(1), "2025-01-15 10:05", CB_HOT, METAMASK, "1.9995", 21000, 20))
# 2. MetaMask -> Ledger (both own: R1)
t2 = normal(h(2), "2025-01-20 09:00", METAMASK, LEDGER, "0.6", 21000, 18)
eth_mm["normal"].append(t2)
eth_ledger["normal"].append(t2)
# 3. Approve USDC spend (fee only: R11)
eth_mm["normal"].append(normal(h(3), "2025-02-02 12:00", METAMASK, USDC_ETH, "0", 46000, 20, "0x095ea7b3" + "0" * 128, "approve(address spender, uint256 amount)"))
# 4. Uniswap swap 0.5 ETH -> 1399.12 USDC (R7)
eth_mm["normal"].append(normal(h(4), "2025-02-03 15:00", METAMASK, UNI_ROUTER, "0.5", 150000, 20, "0x3593564c" + "0" * 64, "execute(bytes commands, bytes[] inputs, uint256 deadline)"))
eth_mm["token"].append(token(h(4), "2025-02-03 15:00", UNI_ROUTER, METAMASK, USDC_ETH, "1399.12", 6, "USDC", "USD Coin", 12))
# 5. Bridge 1000 USDC Ethereum -> Base via Across (R4)
eth_mm["normal"].append(normal(h(5), "2025-02-10 08:00", METAMASK, ACROSS, "0", 90000, 22, "0x7b939232" + "0" * 64, "depositV3(...)"))
eth_mm["token"].append(token(h(5), "2025-02-10 08:00", METAMASK, ACROSS, USDC_ETH, "1000", 6, "USDC", "USD Coin", 7))
base_mm["token"].append(token(h(6), "2025-02-10 08:25", RELAYER, METAMASK, USDC_BASE, "999.2", 6, "USDC", "USD Coin", 3))
# 6. Swap on Base: 500 USDC -> 0.188 ETH through an unlisted router (R8 -> AI)
base_mm["normal"].append(normal(h(7), "2025-02-11 13:00", METAMASK, BASE_DEX, "0", 180000, 1, "0x5ae401dc" + "0" * 64, "multicall(uint256 deadline, bytes[] data)"))
base_mm["token"].append(token(h(7), "2025-02-11 13:00", METAMASK, BASE_DEX, USDC_BASE, "500", 6, "USDC", "USD Coin", 4))
base_mm["internal"].append(internal(h(7), "2025-02-11 13:00", BASE_DEX, METAMASK, "0.188"))
# 7. Wrap 0.2 ETH -> WETH (no Transfer event; the WETH leg is synthesized) (R5)
eth_mm["normal"].append(normal(h(8), "2025-03-01 10:00", METAMASK, WETH, "0.2", 45000, 20, "0xd0e30db0", "deposit()"))
# 8. Stake 0.3 ETH -> stETH with Lido (R8 -> AI says stake_deposit)
eth_mm["normal"].append(normal(h(9), "2025-03-05 11:00", METAMASK, STETH, "0.3", 80000, 20, "0xa1903eab" + "0" * 64, "submit(address _referral)"))
eth_mm["token"].append(token(h(9), "2025-03-05 11:00", ZERO, METAMASK, STETH, "0.299999999999999999", 18, "stETH", "Liquid staked Ether 2.0", 21))
# 9. Airdrop of a priced token on Base (R10 0.70 -> AI, still unsure -> question)
base_mm["token"].append(token(h(10), "2025-04-02 16:00", DROPPER, METAMASK, BASED_TOKEN, "1200", 18, "BASED", "Based Demo Token", 2))
# 10. Spam token with a scam link in its name (R2)
eth_mm["token"].append(token(h(11), "2025-04-10 03:00", SPAMMER, METAMASK, SPAM_TOKEN, "5000", 18, "USDC-AIRDROP", "Visit usdc-airdrop.com to claim", 88))
# 11. Ledger sends 0.4 ETH to an unknown address (R12 -> question)
eth_ledger["normal"].append(normal(h(12), "2025-05-20 18:30", LEDGER, STRANGER, "0.4", 21000, 15))

os.makedirs(os.path.join(ROOT, "evm", "ethereum"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "evm", "base"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "solana"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "prices"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "csv"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "llm"), exist_ok=True)


def dump(path, data):
    with open(os.path.join(ROOT, path), "w", newline="\n") as f:
        json.dump(data, f, indent=2)
        f.write("\n")


dump(f"evm/ethereum/{METAMASK}.json", eth_mm)
dump(f"evm/ethereum/{LEDGER}.json", eth_ledger)
dump(f"evm/base/{METAMASK}.json", base_mm)

SIG = lambda n: f"DemoSig{n}" + "1" * (88 - len(f"DemoSig{n}"))
solana = [
    # Coinbase withdrawal arrives in Phantom (matched to the CSV Send row)
    {"signature": SIG(1), "timestamp": ts("2025-07-02 09:10"), "type": "TRANSFER", "source": "SYSTEM_PROGRAM", "fee": 5000, "feePayer": CB_SOL,
     "nativeTransfers": [{"fromUserAccount": CB_SOL, "toUserAccount": PHANTOM, "amount": 9990000000}], "tokenTransfers": [],
     "instructions": [{"programId": "11111111111111111111111111111111"}]},
    # Jupiter swap 4 SOL -> 600.5 USDC (R7)
    {"signature": SIG(2), "timestamp": ts("2025-07-10 14:00"), "type": "SWAP", "source": "JUPITER", "fee": 5000, "feePayer": PHANTOM,
     "nativeTransfers": [{"fromUserAccount": PHANTOM, "toUserAccount": JUP_POOL, "amount": 4000000000}],
     "tokenTransfers": [{"fromUserAccount": JUP_POOL, "toUserAccount": PHANTOM, "mint": USDC_SOL, "tokenAmount": 600.5, "tokenStandard": "Fungible"}],
     "instructions": [{"programId": JUPITER}]},
    # An unpriced token arrives (AI calls it an airdrop; no price -> question)
    {"signature": SIG(3), "timestamp": ts("2025-08-15 20:00"), "type": "TRANSFER", "source": "SYSTEM_PROGRAM", "fee": 5000, "feePayer": BONK_SENDER,
     "nativeTransfers": [],
     "tokenTransfers": [{"fromUserAccount": BONK_SENDER, "toUserAccount": PHANTOM, "mint": BONK_MINT, "tokenAmount": 50000, "tokenStandard": "Fungible", "symbol": "BONKISH"}],
     "instructions": [{"programId": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"}]},
]
dump(f"solana/{PHANTOM}.json", solana)

csv = """Transactions
User,Demo User,demo-user-id
ID,Timestamp,Transaction Type,Asset,Quantity Transacted,Price Currency,Price at Transaction,Subtotal,Total (inclusive of fees and/or spread),Fees and/or Spread,Notes
cb-001,2024-11-04 15:30:00 UTC,Buy,ETH,3,USD,$2400.00,$7200.00,$7229.99,$29.99,Bought 3 ETH for 7229.99 USD
cb-002,2025-01-15 10:00:00 UTC,Send,ETH,-2,USD,$3300.00,,,,Sent 2 ETH to 0xa11ce0000000000000000000000000000000000a
cb-003,2025-06-12 14:00:00 UTC,Sell,ETH,-1.5,USD,$2600.00,$3900.00,$3880.50,$19.50,Sold 1.5 ETH for 3880.50 USD
cb-004,2025-07-01 12:00:00 UTC,Buy,SOL,10,USD,$150.00,$1500.00,$1509.00,$9.00,Bought 10 SOL for 1509.00 USD
cb-005,2025-07-02 09:00:00 UTC,Send,SOL,-10,USD,$152.00,,,,Sent 10 SOL to PhantomDemoWa11et1111111111111111111111111
cb-006,2025-08-01 00:00:00 UTC,Staking Income,SOL,0.05,USD,$170.00,$8.50,$8.50,$0.00,
cb-007,2025-03-03 16:00:00 UTC,Buy,BTC,0.05,USD,$90000.00,$4500.00,$4524.99,$24.99,Bought 0.05 BTC for 4524.99 USD
cb-008,2025-03-05 11:00:00 UTC,Send,BTC,-0.05,USD,$88000.00,,,,Sent 0.05 BTC to bc1qvfshx6tnv3jk6mmrdakxgum5daexzem9cv7eq6
"""
with open(os.path.join(ROOT, "csv", "coinbase_demo.csv"), "w", newline="\n") as f:
    f.write(csv)

# Coinbase withdrawal lands in Bitcoin cold storage (matched to the CSV Send row)
bitcoin = [{
    "txid": "b7c0" + "0" * 59 + "1",
    "fee": 10000,
    "status": {"confirmed": True, "block_time": ts("2025-03-05 11:20")},
    "vin": [{"prevout": {"scriptpubkey_address": CB_BTC, "value": 120000000}}],
    "vout": [{"scriptpubkey_address": COLD_BTC, "value": 5000000}, {"scriptpubkey_address": CB_BTC, "value": 114990000}],
}]
os.makedirs(os.path.join(ROOT, "bitcoin"), exist_ok=True)
dump(f"bitcoin/{COLD_BTC}.json", bitcoin)

# What Coinbase reported on Form 1099-DA for 2025: gross proceeds only, no basis (basis reporting starts with 2026 sales).
form_1099da = """Description,Units,Date acquired,Date sold or disposed,Proceeds,Cost or other basis,Basis reported to IRS
Ethereum (ETH),1.5,,06/12/2025,3880.50,,No
"""
with open(os.path.join(ROOT, "csv", "coinbase_1099da_demo.csv"), "w", newline="\n") as f:
    f.write(form_1099da)

eth_prices = {
    "2024-11-04 15:30": "2400", "2025-01-15 10:00": "3300", "2025-01-15 10:05": "3300", "2025-01-20 09:00": "3200",
    "2025-02-02 12:00": "2850", "2025-02-03 15:00": "2800", "2025-02-10 08:00": "2700", "2025-02-10 08:25": "2700",
    "2025-02-11 13:00": "2650", "2025-03-01 10:00": "2200", "2025-03-05 11:00": "2150", "2025-04-02 16:00": "1800",
    "2025-04-10 03:00": "1550", "2025-05-20 18:30": "2500", "2025-06-12 14:00": "2600",
}
series_eth = [[ts(k), v] for k, v in eth_prices.items()]
usdc_pts = [[ts(k), "1"] for k in eth_prices] + [[ts("2025-07-10 14:00"), "1"]]
sol_prices = {"2025-07-01 12:00": "150", "2025-07-02 09:00": "152", "2025-07-02 09:10": "152", "2025-07-10 14:00": "160", "2025-08-01 00:00": "170", "2025-08-15 20:00": "175"}
prices = {
    "coingecko:ethereum": series_eth,
    f"ethereum:{WETH}": series_eth,
    f"ethereum:{STETH}": series_eth,
    f"ethereum:{USDC_ETH}": usdc_pts,
    f"base:{USDC_BASE}": usdc_pts,
    f"solana:{USDC_SOL}": usdc_pts,
    "coingecko:solana": [[ts(k), v] for k, v in sol_prices.items()],
    f"base:{BASED_TOKEN}": [[ts("2025-04-02 16:00"), "0.85"]],
    "coingecko:bitcoin": [[ts("2025-03-03 16:00"), "90000"], [ts("2025-03-05 11:00"), "88000"], [ts("2025-03-05 11:20"), "88000"]],
}
dump("prices/demo.json", prices)

llm = {
    h(7): {"category": "swap", "confidence": 0.93,
           "rationale": "Sent 500 USDC to a contract and got 0.188 ETH back in the same transaction on Base. That is a swap of USDC for ETH."},
    h(9): {"category": "stake_deposit", "confidence": 0.95,
           "rationale": "Sent 0.3 ETH to Lido and received about the same amount of stETH back. This is staking ETH with Lido, not a sale."},
    h(10): {"category": "income_airdrop", "confidence": 0.72,
            "rationale": "Received 1,200 BASED from an address that isn't yours without sending anything. It looks like an airdrop, but it could also be a payment or a transfer from someone you know.",
            "questionForUser": "Did you get these 1,200 BASED tokens from a project airdrop or reward?"},
    SIG(3): {"category": "income_airdrop", "confidence": 0.9,
             "rationale": "Received 50,000 BONKISH from an outside address without sending anything back. This looks like an airdrop."},
}
dump("llm/demo.json", llm)
print("fixtures written")
