/**
 * THE OASIS POOL #27/30 — STAGE 4: RAIL SLICES, SIGNER DELIVERY, LEDGER, CHECKPOINT & LOG
 * Full Path: src/oasis/pools/27_f2pool-scrypt-na/workflow.ts
 * Next Code: src/oasis/pools/27_f2pool-scrypt-na/pipeflow.ts
 */
import { createOasisPoolModule } from '../../core/oasisPipelineTemplate.ts';
import type {
  OasisConnectionStdioOutput,
  OasisEngineSolveOutput,
  OasisPoolCheckpointRecord,
  OasisSignerDeliveryReceipt,
  OasisWorkerCommitmentOutput,
  OasisWorkflowExecutionContext,
} from '../../core/oasisTypes.ts';

export const ENDPOINT_ID = "f2pool-scrypt-na" as const;
export const WORKFLOW_FULL_PATH = "src/oasis/pools/27_f2pool-scrypt-na/workflow.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/27_f2pool-scrypt-na/pipeflow.ts" as const;

const mod = createOasisPoolModule(ENDPOINT_ID);

export function packageSignRecordAndCheckpoint(
  solveOut: OasisEngineSolveOutput,
  connOut: OasisConnectionStdioOutput,
  workerOut: OasisWorkerCommitmentOutput,
  ctx: OasisWorkflowExecutionContext,
): {
  receipt: OasisSignerDeliveryReceipt;
  checkpoint: OasisPoolCheckpointRecord;
  stdoutLine: string;
  stdoutFrameSha256: string;
} {
  return mod.workflow.packageSignRecordAndCheckpoint(solveOut, connOut, workerOut, ctx);
}
