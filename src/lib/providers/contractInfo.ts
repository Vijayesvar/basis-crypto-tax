import selectors from "@fixtures/selectors.json";
import { fetchJson } from "./http";
import { etherscanContractName } from "./etherscan";
import type { ContractInfoProvider } from "./types";

const BUNDLED = selectors as Record<string, string>;

export function bundledMethodName(selector: string): string | null {
  const sig = BUNDLED[selector.toLowerCase()];
  return sig ? sig.split("(")[0]! : null;
}

export class LiveContractInfo implements ContractInfoProvider {
  async methodName(selector: string): Promise<string | null> {
    const b = bundledMethodName(selector);
    if (b) return b;
    try {
      const body = await fetchJson<{ results: { text_signature: string; id: number }[] }>(
        `https://www.4byte.directory/api/v1/signatures/?hex_signature=${selector}`,
        { deadline: Date.now() + 4000 },
      );
      // 4byte can return several collisions; the oldest registered (lowest id) is usually the real one.
      const best = [...(body.results ?? [])].sort((a, b) => a.id - b.id)[0];
      return best ? best.text_signature.split("(")[0]! : null;
    } catch {
      return null;
    }
  }
  async contractName(chain: string, address: string): Promise<string | null> {
    try {
      return await etherscanContractName(chain, address, Date.now() + 4000);
    } catch {
      return null;
    }
  }
}

export class FixtureContractInfo implements ContractInfoProvider {
  async methodName(selector: string) {
    return bundledMethodName(selector);
  }
  async contractName() {
    return null;
  }
}
