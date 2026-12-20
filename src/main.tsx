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
import { initOmega39BigIntEngine } from './omega39BigIntEngine.ts';
import { initAzazelSequentialKernel } from './azazelSequentialKernel.ts';
import { initHermitianHamiltonianSolver } from './hermitianHamiltonianSolver.ts';
import { initCrystallineAdmissionUi } from './crystallineAdmissionUi.ts';
import { initWorldEngineUi } from './worldEngineUi.ts';
import { initHtosUi } from './htosUi.ts';
import { initStrangeLoopUi } from './strangeLoopUi.ts';
import { initUnifiedPlatformUi } from './unifiedPlatformUi.ts';
import { initUltimateGraphUi } from './ultimateGraphUi.ts';
import { initBackupQuineUi } from './backupQuineUi.ts';
import { initGaiaOasisPortal3d } from './gaiaOasisPortal3d.ts';

(window as unknown as { __gaiaInitOasisPortal?: typeof initGaiaOasisPortal3d }).__gaiaInitOasisPortal =
  initGaiaOasisPortal3d;

import { initTorsionAndJetsonUi } from './torsionUi.ts';
import { initLisaJoulsUi } from './lisaJoulsUi.ts';
import { initHamiltonianDyesUi } from './hamiltonianDyesUi.ts';
import { initMultiChainMiningOrchestrator } from './multiChainMiningOrchestrator.ts';
import { initMultiChainMiningUi } from './multiChainMiningUi.ts';
import { initOmniSpiderOsmosisUi } from './omniSpiderOsmosisShare.ts';
import { initRateExceededBypass } from './rateExceededBypass.ts';

initGaiaDriveBridge();
initDriveSparseMount();
initMerklePowD3Chart();
initMemoryStreamD3Panel();
initGenesis3Evidence();
initLivingSystemConvergence();
initDriveAlgorithmsEngine();
initRuntimeAutonomyEngine();
initOmega39BigIntEngine();
initAzazelSequentialKernel();
initHermitianHamiltonianSolver();
initCrystallineAdmissionUi();
initWorldEngineUi();
initHtosUi();
initStrangeLoopUi();
initUnifiedPlatformUi();
initUltimateGraphUi();
initBackupQuineUi();
initTorsionAndJetsonUi();
initLisaJoulsUi();
initHamiltonianDyesUi();
initMultiChainMiningOrchestrator();
initMultiChainMiningUi();
initOmniSpiderOsmosisUi();
initRateExceededBypass();
void gaiaLinearWorkflow;
void aiInstancesCoordinator;
void gaiaLiveVoice;

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
