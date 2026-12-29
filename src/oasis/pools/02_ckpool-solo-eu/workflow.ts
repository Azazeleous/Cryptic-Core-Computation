/**
 * THE OASIS POOL #02/30 — STAGE 4: RAIL SLICES, SIGNER DELIVERY, LEDGER, CHECKPOINT & LOG
 * Full Path: src/oasis/pools/02_ckpool-solo-eu/workflow.ts
 * Next Code: src/oasis/pools/02_ckpool-solo-eu/pipeflow.ts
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

export const ENDPOINT_ID = "ckpool-solo-eu" as const;
export const WORKFLOW_FULL_PATH = "src/oasis/pools/02_ckpool-solo-eu/workflow.ts" as const;
export const NEXT_CODE_FULL_PATH = "src/oasis/pools/02_ckpool-solo-eu/pipeflow.ts" as const;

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
