import { initRateExceededBypass } from './rateExceededBypass.ts';
initRateExceededBypass();

import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initGaiaDriveBridge } from './drivePackageBridge.ts';
import { initDriveSparseMount } from './driveSparseMount.ts';
import { initMerklePowD3Chart } from './merklePowD3Chart.ts';
import { initMemoryStreamD3Panel } from './memoryStreamD3Panel.ts';
import { initGenesis3Evidence } from './genesis3Evidence.ts';
import { initLivingSystemConvergence } from './livingSystemConvergence.ts';
import { gaiaLinearWorkflow } from './linearWorkflow.ts';
import { aiInstancesCoordinator } from './aiInstances.ts';
import { gaiaLiveVoice } from './liveVoiceClient.ts';
import { initDriveAlgorithmsEngine } from './driveAlgorithmsEngine.ts';
import { initRuntimeAutonomyEngine } from './runtimeAutonomyEngine.ts';
import { initGaiaEnclavePrismUi } from './gaiaEnclavePrismUi.ts';
import { initReceiptsPriceLedgerUi } from './receiptsPriceLedgerUi.tsx';
import { initHtosUi } from './htosUi.ts';
import { initBhttpSwarmTelemetryModule } from './bhttpSwarmTelemetryUi.ts';
import { initTorsionAndJetsonUi } from './torsionUi.ts';
import { initStrangeLoopUi } from './strangeLoopUi.ts';
import { initAdamAcceptanceDashboardUi } from './adamAcceptanceDashboardUi.ts';
import { initAdamEngineV1Ui } from './adamEngineV1Ui.ts';
import { initXtermGithubCordovaUi } from './xtermGithubCordovaUi.ts';
import { initWorkspaceAndFreeAiUi } from './workspaceAndFreeAiUi.ts';
import { initApkBridgeClient } from './runtime/apkBridgeClient.ts';
import { initWorkspaceQuineHudUi } from './runtime/workspaceQuineHudUi.ts';
import { initSubNanoRenderPacer } from './runtime/subNanoRenderPacer.ts';

initApkBridgeClient();
initGaiaDriveBridge();
initDriveSparseMount();
initMerklePowD3Chart();
initMemoryStreamD3Panel();
initGenesis3Evidence();
initLivingSystemConvergence();
initDriveAlgorithmsEngine();
initRuntimeAutonomyEngine();
initGaiaEnclavePrismUi();
void initReceiptsPriceLedgerUi();
try { initHtosUi(); } catch {}
try { initBhttpSwarmTelemetryModule(); } catch {}
try { initTorsionAndJetsonUi(); } catch {}
try { initStrangeLoopUi(); } catch {}
try { initAdamAcceptanceDashboardUi(); } catch {}
try { initAdamEngineV1Ui(); } catch {}
try { initXtermGithubCordovaUi(); } catch {}
try { initWorkspaceAndFreeAiUi(); } catch {}
try { initWorkspaceQuineHudUi(); } catch {}
try { initSubNanoRenderPacer(); } catch {}
void gaiaLinearWorkflow;
void aiInstancesCoordinator;
void gaiaLiveVoice;

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
