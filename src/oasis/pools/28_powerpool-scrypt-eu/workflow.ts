/**
 * THE OASIS POOL #28/30 — STAGE 4: RAIL SLICES, SIGNER DELIVERY, LEDGER, CHECKPOINT & LOG
 * Full Path: src/oasis/pools/28_powerpool-scrypt-eu/workflow.ts
 * Next Code: src/oasis/pools/28_powerpool-scrypt-eu/pipeflow.ts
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

export const ENDPOINT_ID = "powerpool-scrypt-eu" as const;
export const WORKFLOW_FULL_PATH = "src/oasis/pools/28_powerpool-scrypt-eu/workflow.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/28_powerpool-scrypt-eu/pipeflow.ts" as const;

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
