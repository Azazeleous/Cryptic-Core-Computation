/**
 * THE OASIS POOL #14/30 — STAGE 1: MAX-DIFFICULTY ENGINE
 * Full Path: src/oasis/pools/14_nanopool-randomx/engine.ts
 * Next Code: src/oasis/pools/14_nanopool-randomx/connection.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type { OasisEngineSolveOutput, OasisWorkerFineTunedParams } from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "nanopool-randomx" as const;
export const ENGINE_FULL_PATH = "src/oasis/pools/14_nanopool-randomx/engine.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/14_nanopool-randomx/connection.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export function solveMaxDifficultyInstant(
  params: OasisWorkerFineTunedParams,
  walletAddress: string,
  railSliceId: string,
  iterationCount: number,
): OasisEngineSolveOutput {
  return mod.engine.solveMaxDifficultyInstant(params, walletAddress, railSliceId, iterationCount);
}
