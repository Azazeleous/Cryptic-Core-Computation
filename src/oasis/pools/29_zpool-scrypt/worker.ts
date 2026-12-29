/**
 * THE OASIS POOL #29/30 — STAGE 3: DEDICATED FINE-TUNED WORKER & COMMITMENT
 * Full Path: src/oasis/pools/29_zpool-scrypt/worker.ts
 * Next Code: src/oasis/pools/29_zpool-scrypt/workflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerCommitmentOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "zpool-scrypt" as const;
export const WORKER_FULL_PATH = "src/oasis/pools/29_zpool-scrypt/worker.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/29_zpool-scrypt/workflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export const DEFAULT_WORKER_PARAMS: OasisWorkerFineTunedParams = mod.defaultWorkerParams;

export function commitDedicatedWork(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  params: OasisWorkerFineTunedParams,
): OasisWorkerCommitmentOutput {
  return mod.worker.commitDedicatedWork(solveOut, connOut, params);
}
