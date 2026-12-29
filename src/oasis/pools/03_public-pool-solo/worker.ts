/**
 * THE OASIS POOL #03/30 — STAGE 3: DEDICATED FINE-TUNED WORKER & COMMITMENT
 * Full Path: src/oasis/pools/03_public-pool-solo/worker.ts
 * Next Code: src/oasis/pools/03_public-pool-solo/workflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerCommitmentOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "public-pool-solo" as const;
export const WORKER_FULL_PATH = "src/oasis/pools/03_public-pool-solo/worker.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/03_public-pool-solo/workflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export const DEFAULT_WORKER_PARAMS: OasisWorkerFineTunedParams = mod.defaultWorkerParams;

export function commitDedicatedWork(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  params: OasisWorkerFineTunedParams,
): OasisWorkerCommitmentOutput {
  return mod.worker.commitDedicatedWork(solveOut, connOut, params);
}
