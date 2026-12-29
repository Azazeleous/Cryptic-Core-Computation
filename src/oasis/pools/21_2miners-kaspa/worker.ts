/**
 * THE OASIS POOL #21/30 — STAGE 3: DEDICATED FINE-TUNED WORKER & COMMITMENT
 * Full Path: src/oasis/pools/21_2miners-kaspa/worker.ts
 * Next Code: src/oasis/pools/21_2miners-kaspa/workflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerCommitmentOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "2miners-kaspa" as const;
export const WORKER_FULL_PATH = "src/oasis/pools/21_2miners-kaspa/worker.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/21_2miners-kaspa/workflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export const DEFAULT_WORKER_PARAMS: OasisWorkerFineTunedParams = mod.defaultWorkerParams;

export function commitDedicatedWork(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  params: OasisWorkerFineTunedParams,
): OasisWorkerCommitmentOutput {
  return mod.worker.commitDedicatedWork(solveOut, connOut, params);
}
