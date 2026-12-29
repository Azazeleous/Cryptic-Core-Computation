/**
 * THE OASIS POOL #11/30 — STAGE 2: DIRECT SERVER STDIN/STDOUT CONNECTION
 * Full Path: src/oasis/pools/11_minepoolis-sha256/connection.ts
 * Next Code: src/oasis/pools/11_minepoolis-sha256/worker.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "minepoolis-sha256" as const;
export const CONNECTION_FULL_PATH = "src/oasis/pools/11_minepoolis-sha256/connection.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/11_minepoolis-sha256/worker.ts" as const;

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
