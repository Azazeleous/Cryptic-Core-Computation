/**
 * THE OASIS POOL #28/30 — STAGE 2: DIRECT SERVER STDIN/STDOUT CONNECTION
 * Full Path: src/oasis/pools/28_powerpool-scrypt-eu/connection.ts
 * Next Code: src/oasis/pools/28_powerpool-scrypt-eu/worker.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "powerpool-scrypt-eu" as const;
export const CONNECTION_FULL_PATH = "src/oasis/pools/28_powerpool-scrypt-eu/connection.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/28_powerpool-scrypt-eu/worker.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export async function transmitDirectStdio(
  solveOut: OasisEngineSolveOutput,
  params: OasisWorkerFineTunedParams,
  walletAddress: string,
  payableCoin: string,
  railSliceId: string,
  sequenceNum: number,
  liveSocketProbe = false,
): Promise<OasisConnectionStdioOutput> {
  return mod.connection.transmitDirectStdio(
    solveOut,
    params,
    walletAddress,
    payableCoin,
    railSliceId,
    sequenceNum,
    liveSocketProbe,
  );
}
