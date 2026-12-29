/**
 * THE OASIS POOL #16/30 — STAGE 3: DEDICATED FINE-TUNED WORKER & COMMITMENT
 * Full Path: src/oasis/pools/16_minepoolis-randomx/worker.ts
 * Next Code: src/oasis/pools/16_minepoolis-randomx/workflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerCommitmentOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "minepoolis-randomx" as const;
export const WORKER_FULL_PATH = "src/oasis/pools/16_minepoolis-randomx/worker.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/16_minepoolis-randomx/workflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export const DEFAULT_WORKER_PARAMS: OasisWorkerFineTunedParams = mod.defaultWorkerParams;

export function commitDedicatedWork(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  params: OasisWorkerFineTunedParams,
): OasisWorkerCommitmentOutput {
  return mod.worker.commitDedicatedWork(solveOut, connOut, params);
}
