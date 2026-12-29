/**
 * THE OASIS POOL #10/30 — STAGE 5: FULL PIPEFLOW & BROADCAST TRIGGER TO NEXT POOL
 * Full Path: src/oasis/pools/10_powerpool-sha256-eu/pipeflow.ts
 * Next Code: src/oasis/pools/11_minepoolis-sha256/pipeflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import { ENGINE_FULL_PATH, solveMaxDifficultyInstant } from './engine.ts';
import { CONNECTION_FULL_PATH, transmitDirectStdio } from './connection.ts';
import { WORKER_FULL_PATH, commitDedicatedWork } from './worker.ts';
import { WORKFLOW_FULL_PATH, packageSignRecordAndCheckpoint } from './workflow.ts';
import type { OasisPipeflowExecutionResult, OasisPipeflowRunInput } from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "powerpool-sha256-eu" as const;
export const PIPEFLOW_FULL_PATH = "src/oasis/pools/10_powerpool-sha256-eu/pipeflow.ts" as const;
export const NEXT_POOL_PIPEFLOW_FULL_PATH = "src/oasis/pools/11_minepoolis-sha256/pipeflow.ts" as const;

export const LINKED_STAGE_PATHS = {
  engine: ENGINE_FULL_PATH,
  connection: CONNECTION_FULL_PATH,
  worker: WORKER_FULL_PATH,
  workflow: WORKFLOW_FULL_PATH,
  pipeflow: PIPEFLOW_FULL_PATH,
  nextPoolPipeflow: NEXT_POOL_PIPEFLOW_FULL_PATH,
} as const;

const mod = createOasisPoolModule(ENDPOINT_ID);
// Bind explicit folder-level stage functions directly into the pool module
mod.engine.solveMaxDifficultyInstant = solveMaxDifficultyInstant;
mod.connection.transmitDirectStdio = transmitDirectStdio;
mod.worker.commitDedicatedWork = commitDedicatedWork;
mod.workflow.packageSignRecordAndCheckpoint = packageSignRecordAndCheckpoint;

export async function executePipeflow(
  input: OasisPipeflowRunInput,
): Promise<OasisPipeflowExecutionResult> {
  return mod.pipeflow.executePipeflow(input);
}

export const poolModule = mod;
