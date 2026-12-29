/**
 * THE OASIS POOL #10/30 — STAGE 3: DEDICATED FINE-TUNED WORKER & COMMITMENT
 * Full Path: src/oasis/pools/10_powerpool-sha256-eu/worker.ts
 * Next Code: src/oasis/pools/10_powerpool-sha256-eu/workflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisWorkerCommitmentOutput,
  OasisWorkerFineTunedParams,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "powerpool-sha256-eu" as const;
export const WORKER_FULL_PATH = "src/oasis/pools/10_powerpool-sha256-eu/worker.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/10_powerpool-sha256-eu/workflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export const DEFAULT_WORKER_PARAMS: OasisWorkerFineTunedParams = mod.defaultWorkerParams;

export function commitDedicatedWork(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  params: OasisWorkerFineTunedParams,
): OasisWorkerCommitmentOutput {
  return mod.worker.commitDedicatedWork(solveOut, connOut, params);
}
