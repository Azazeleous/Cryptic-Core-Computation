/**
 * 3D "0.0.0.0" 6-Second Space-Hold Portal -> Island of GAIA (OASIS / Eye of Sumahale)
 *
 * Interactive 3D Traversal:
 *  - Focus camera center onto 0.0.0.0 (flushOriginCore convergence origin)
 *  - Hold Spacebar (or reticle hold button) for 6.0s -> GSAP transition into the OASIS
 *  - Renders animated seashore windstorm ocean & coastal island floor, circular clock horizon ring,
 *    winged Spyro-inspired dragon weaving through glowing torus hula-hoops, four orbiting moons
 *    with color-coded ropes linked to geodesically mutating prisms, and the Eye of Sumahale
 *    Personal Digest Vault HUD.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface OasisPortalInitParams {
  THREE: any;
  scene: any;
  camera: any;
  masterGroup: any;
  celestialGroup?: any;
  originTarget?: any;
  keysPressed: Record<string, boolean>;
  onResetCamera?: () => void;
}

export interface OasisPortalController {
  isActive: () => boolean;
  isTransitioning: () => boolean;
  enter: () => void;
  exit: () => void;
  update: (dt: number) => void;
  dispose: () => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const HOLD_TARGET_SEC = 6.0;

export function initGaiaOasisPortal3d(params: OasisPortalInitParams): OasisPortalController {
  const { THREE, scene, camera, masterGroup, celestialGroup, originTarget, keysPressed, onResetCamera } = params;
  const gsapLib = typeof window !== 'undefined' ? (window as any).gsap : null;
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let active = false;
  let transitioning = false;
  let holdElapsedSec = 0;
  let pointerHolding = false;
  let oasisTime = 0;
  let lastHudSyncAt = 0;

  // Pre-allocated math helpers (zero per-frame GC churn)
  const _projVec = new THREE.Vector3();
  const _worldOrigin = new THREE.Vector3();
  const _dragonNext = new THREE.Vector3();
  const _lookAtTarget = new THREE.Vector3(0, 2.4, 0);

  // Save original void scene atmosphere
  const origBgHex = scene.background ? scene.background.getHex() : 0x020617;
  const origFogHex = scene.fog?.color ? scene.fog.color.getHex() : 0x020617;
  const origFogDensity = scene.fog?.density ?? 0.016;

  // =========================================================================
  // 1. CONSTRUCT ISLAND OF GAIA / EYE OF SUMAHALE 3D GROUP
  // =========================================================================
  const oasisGroup = new THREE.Group();
  oasisGroup.visible = false;
  scene.add(oasisGroup);

  // Coastal lighting
  const oasisHemi = new THREE.HemisphereLight(0x7dd3fc, 0x0f172a, 0.95);
  const oasisSun = new THREE.DirectionalLight(0xfef08a, 1.4);
  oasisSun.position.set(18, 32, 14);
  const oasisRim = new THREE.PointLight(0xa855f7, 2.2, 65);
  oasisRim.position.set(-14, 10, -16);
  oasisGroup.add(oasisHemi, oasisSun, oasisRim);

  // Windstorm Seashore Ocean (animated wave vertex mesh)
  const oceanGeo = new THREE.PlaneGeometry(160, 160, 44, 44);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanPosAttr = oceanGeo.attributes.position;
  const oceanBaseY = new Float32Array(oceanPosAttr.count);
  for (let i = 0; i < oceanPosAttr.count; i++) {
    oceanBaseY[i] = oceanPosAttr.getY(i);
  }
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x072c4d,
    emissive: 0x021224,
    roughness: 0.22,
    metalness: 0.65,
    flatShading: true,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = -2.2;
  oasisGroup.add(oceanMesh);

  // Island Ground Terrace & Shoreline Ring (layered cylinders, bottom-grounded)
  const islandGroup = new THREE.Group();
  const sandShore = new THREE.Mesh(
    new THREE.CylinderGeometry(13.8, 16.5, 1.4, 36),
    new THREE.MeshStandardMaterial({ color: 0xd6b48a, roughness: 0.88, metalness: 0.05 })
  );
  sandShore.position.y = -1.6;
  const basaltPlateau = new THREE.Mesh(
    new THREE.CylinderGeometry(10.2, 12.6, 1.3, 24),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.25 })
  );
  basaltPlateau.position.y = -0.5;
  const eyeDialFloor = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 9.6, 48),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x082f49,
      roughness: 0.45,
      metalness: 0.4,
      side: THREE.DoubleSide,
    })
  );
  eyeDialFloor.rotation.x = -Math.PI / 2;
  eyeDialFloor.position.y = 0.18;
  islandGroup.add(sandShore, basaltPlateau, eyeDialFloor);
  oasisGroup.add(islandGroup);

  // Giant Circular Clock Ring + 12 Monolith Markers + Sweep Hands
  const clockGroup = new THREE.Group();
  clockGroup.position.y = 0.25;
  const outerClockTorus = new THREE.Mesh(
    new THREE.TorusGeometry(21.5, 0.28, 12, 72),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      roughness: 0.28,
      metalness: 0.82,
    })
  );
  outerClockTorus.rotation.x = Math.PI / 2;
  clockGroup.add(outerClockTorus);

  const markerGeo = new THREE.BoxGeometry(0.42, 2.2, 0.42);
  for (let h = 0; h < 12; h++) {
    const ang = (h / 12) * Math.PI * 2;
    const marker = new THREE.Mesh(
      markerGeo,
      new THREE.MeshStandardMaterial({
        color: h % 3 === 0 ? 0xfacc15 : 0x38bdf8,
        emissive: h % 3 === 0 ? 0x713f12 : 0x075985,
        roughness: 0.35,
        metalness: 0.7,
      })
    );
    marker.position.set(Math.cos(ang) * 21.5, 1.0, Math.sin(ang) * 21.5);
    marker.lookAt(0, 1.0, 0);
    clockGroup.add(marker);
  }

  const picosecondHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.12, 18.5),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, roughness: 0.2, metalness: 0.85 })
  );
  picosecondHand.position.z = 9.0;
  const picosecondPivot = new THREE.Group();
  picosecondPivot.position.y = 0.2;
  picosecondPivot.add(picosecondHand);
  clockGroup.add(picosecondPivot);
  oasisGroup.add(clockGroup);

  // Windstorm Spray Particles
  const sprayCount = 420;
  const sprayPos = new Float32Array(sprayCount * 3);
  for (let i = 0; i < sprayCount; i++) {
    const r = 10 + Math.random() * 48;
    const th = Math.random() * Math.PI * 2;
    sprayPos[i * 3] = Math.cos(th) * r;
    sprayPos[i * 3 + 1] = -1.2 + Math.random() * 14;
    sprayPos[i * 3 + 2] = Math.sin(th) * r;
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
  const sprayMat = new THREE.PointsMaterial({
    color: 0xbae6fd,
    size: 0.22,
    transparent: true,
    opacity: 0.65,
  });
  const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
  oasisGroup.add(sprayPoints);

  // Luminous Torus Hula-Hoops along the dragon flight path
  const hoopColors = [0xfacc15, 0x22d3ee, 0xc084fc, 0x34d399, 0xf472b6, 0x38bdf8];
  const hoops: any[] = [];
  for (let i = 0; i < 6; i++) {
    const t = (i / 6) * Math.PI * 2;
    const hx = Math.sin(t) * 14.5;
    const hy = 7.0 + Math.sin(t * 2) * 2.3;
    const hz = Math.cos(t) * 11.5;
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.14, 12, 42),
      new THREE.MeshStandardMaterial({
        color: hoopColors[i % hoopColors.length],
        emissive: hoopColors[i % hoopColors.length],
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.75,
      })
    );
    hoop.position.set(hx, hy, hz);
    const nx = Math.cos(t) * 14.5;
    const ny = Math.cos(t * 2) * 4.6;
    const nz = -Math.sin(t) * 11.5;
    hoop.lookAt(hx + nx, hy + ny, hz + nz);
    oasisGroup.add(hoop);
    hoops.push(hoop);
  }

  // Composite Multi-Part Winged Serpent (Spyro-inspired Iridescent Violet & Gold Glider)
  const dragonGroup = new THREE.Group();
  const dragonBodyMat = new THREE.MeshStandardMaterial({
    color: 0x7e22ce,
    emissive: 0x3b0764,
    roughness: 0.35,
    metalness: 0.55,
  });
  const dragonBellyMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x713f12,
    roughness: 0.25,
    metalness: 0.78,
  });
  const dragonWingMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0x92400e,
    roughness: 0.5,
    metalness: 0.25,
    side: THREE.DoubleSide,
  });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12), dragonBodyMat);
  torso.scale.set(0.85, 0.78, 1.85);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.15, 10), dragonBodyMat);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.26, 1.45);
  const leftHorn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.65, 6), dragonBellyMat);
  leftHorn.position.set(-0.22, 0.62, 1.25);
  leftHorn.rotation.x = -0.45;
  const rightHorn = leftHorn.clone();
  rightHorn.position.x = 0.22;
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.2, 8), dragonBodyMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.set(0, 0.05, -1.9);
  const tailTip = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), dragonBellyMat);
  tailTip.position.set(0, 0.08, -3.0);

  const wingGeo = new THREE.PlaneGeometry(2.35, 1.25);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.35, 0.22, 0.15);
  const leftWingMesh = new THREE.Mesh(wingGeo, dragonWingMat);
  leftWingMesh.rotation.x = -Math.PI / 2;
  leftWingMesh.position.x = -1.25;
  leftWingPivot.add(leftWingMesh);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.35, 0.22, 0.15);
  const rightWingMesh = new THREE.Mesh(wingGeo, dragonWingMat);
  rightWingMesh.rotation.x = -Math.PI / 2;
  rightWingMesh.position.x = 1.25;
  rightWingPivot.add(rightWingMesh);

  dragonGroup.add(torso, head, leftHorn, rightHorn, tail, tailTip, leftWingPivot, rightWingPivot);
  oasisGroup.add(dragonGroup);

  // Four Orbiting Moons + Color Ropes + Four Geodesically Mutating Prisms
  const moonConfigs = [
    { name: 'RUBY', color: 0xf43f5e, phase: 0, basePos: [-5.2, 1.35, -3.5] },
    { name: 'CYAN', color: 0x22d3ee, phase: Math.PI * 0.5, basePos: [5.2, 1.35, -3.5] },
    { name: 'AMBER', color: 0xf59e0b, phase: Math.PI, basePos: [5.2, 1.35, 3.5] },
    { name: 'EMERALD', color: 0x10b981, phase: Math.PI * 1.5, basePos: [-5.2, 1.35, 3.5] },
  ];

  const moons: any[] = [];
  const prisms: any[] = [];
  const ropes: any[] = [];

  for (const cfg of moonConfigs) {
    // Orbiting Moon Sphere
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 24, 24),
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.4,
      })
    );
    oasisGroup.add(moon);
    moons.push(moon);

    // Geodesically Mutating Prism on Island Terrace
    const prism = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.1, 1),
      new THREE.MeshStandardMaterial({
        color: cfg.color,
        emissive: cfg.color,
        emissiveIntensity: 0.3,
        roughness: 0.18,
        metalness: 0.85,
        wireframe: false,
      })
    );
    prism.position.set(cfg.basePos[0], cfg.basePos[1], cfg.basePos[2]);
    oasisGroup.add(prism);
    prisms.push(prism);

    // Color Rope Line connecting Moon -> Prism
    const ropePts = new Float32Array(6);
    const ropeGeo = new THREE.BufferGeometry();
    ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePts, 3));
    const ropeLine = new THREE.Line(
      ropeGeo,
      new THREE.LineBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.85 })
    );
    oasisGroup.add(ropeLine);
    ropes.push(ropeLine);
  }

  // Central Eye of Sumahale Shrine Beacon
  const shrinePillar = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.45, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.65,
      roughness: 0.15,
      metalness: 0.9,
    })
  );
  shrinePillar.position.set(0, 2.3, 0);
  oasisGroup.add(shrinePillar);

  // =========================================================================
  // 2. HUD OVERLAY: 0.0.0.0 RETICLE + 6s PROGRESS RING + EYE OF SUMAHALE VAULT
  // =========================================================================
  // Reticle Overlay (centered, non-blocking when not aligned; note: zero backdrop-filter over WebGL!)
  const reticleOverlay = el(
    'div',
    'hidden fixed inset-0 z-20 pointer-events-none flex items-center justify-center mono'
  );
  const reticleCard = el(
    'div',
    'pointer-events-auto rounded-2xl bg-slate-950/90 border border-amber-400/55 px-4 py-3 flex items-center gap-3 shadow-2xl'
  );

  // SVG Circular 6s Hold Ring
  const svgNS = 'http://www.w3.org/2000/svg';
  const ringSvg = document.createElementNS(svgNS, 'svg');
  ringSvg.setAttribute('width', '54');
  ringSvg.setAttribute('height', '54');
  ringSvg.setAttribute('viewBox', '0 0 54 54');
  const bgCircle = document.createElementNS(svgNS, 'circle');
  bgCircle.setAttribute('cx', '27');
  bgCircle.setAttribute('cy', '27');
  bgCircle.setAttribute('r', '22');
  bgCircle.setAttribute('fill', 'none');
  bgCircle.setAttribute('stroke', '#1e293b');
  bgCircle.setAttribute('stroke-width', '4');

  const circumference = 2 * Math.PI * 22;
  const fgCircle = document.createElementNS(svgNS, 'circle');
  fgCircle.setAttribute('cx', '27');
  fgCircle.setAttribute('cy', '27');
  fgCircle.setAttribute('r', '22');
  fgCircle.setAttribute('fill', 'none');
  fgCircle.setAttribute('stroke', '#facc15');
  fgCircle.setAttribute('stroke-width', '4');
  fgCircle.setAttribute('stroke-linecap', 'round');
  fgCircle.setAttribute('stroke-dasharray', String(circumference));
  fgCircle.setAttribute('stroke-dashoffset', String(circumference));
  fgCircle.setAttribute('transform', 'rotate(-90 27 27)');
  ringSvg.append(bgCircle, fgCircle);

  const reticleTextCol = el('div', 'space-y-1 text-[10px]');
  const reticleTitle = el('div', 'text-amber-300 font-semibold uppercase tracking-wider', '0.0.0.0 ORIGIN LOCKED');
  const reticleSub = el('div', 'text-cyan-200 tabular-nums text-[9px]', 'Hold [SPACE] 6.0s -> Island of GAIA Oasis');
  const reticleBtnRow = el('div', 'flex gap-1.5 pt-0.5');
  const btnHoldPortal = el(
    'button',
    'px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/50 text-[8.5px] font-semibold',
    'HOLD TO ENTER'
  );
  btnHoldPortal.type = 'button';
  const btnDirectPortal = el(
    'button',
    'px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-400/45 text-[8.5px] font-semibold',
    'PORTAL NOW'
  );
  btnDirectPortal.type = 'button';
  reticleBtnRow.append(btnHoldPortal, btnDirectPortal);
  reticleTextCol.append(reticleTitle, reticleSub, reticleBtnRow);
  reticleCard.append(ringSvg, reticleTextCol);
  reticleOverlay.appendChild(reticleCard);
  document.body.appendChild(reticleOverlay);

  // Eye of Sumahale Oasis Personal Digest Vault Overlay (compact bottom-right card, avoids WebGL blur)
  const oasisHud = el(
    'div',
    'hidden fixed bottom-4 right-4 z-30 w-[340px] max-w-[calc(100vw-32px)] rounded-2xl bg-slate-950/92 border border-cyan-400/55 p-3.5 space-y-2 shadow-2xl mono text-[9.5px]'
  );
  oasisHud.id = 'eye-of-sumahale-oasis-hud';
  const oasisHdr = el('div', 'flex items-center justify-between gap-2 border-b border-slate-800 pb-1.5');
  oasisHdr.append(
    el('span', 'text-amber-300 font-bold uppercase tracking-wider text-[10px]', 'Island of GAIA · Eye of Sumahale'),
    el('span', 'px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/40 text-[8px] font-semibold', 'OASIS ACTIVE')
  );
  const oasisDigestGrid = el('div', 'space-y-1 text-[8.5px] tabular-nums text-slate-300');
  const btnExitOasis = el(
    'button',
    'w-full py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/50 text-[9px] font-semibold',
    'RETURN TO 0.0.0.0 HYPERCUBE VOID (ESC)'
  );
  btnExitOasis.type = 'button';
  oasisHud.append(oasisHdr, oasisDigestGrid, btnExitOasis);
  document.body.appendChild(oasisHud);

  function syncOasisDigestHud(): void {
    const snap = (window as any).__gaiaGetBackupDigestSnapshot?.();
    oasisDigestGrid.replaceChildren();
    if (!snap) {
      oasisDigestGrid.append(el('div', 'text-slate-400', 'Syncing Backup Quine Digest…'));
      return;
    }
    oasisDigestGrid.append(
      el('div', 'text-emerald-300', `Lockstep Verdict: ${snap.verdict} (Entries: ${snap.ledgerSize})`),
      el('div', 'text-cyan-200 truncate', `Ledger Head: ${snap.latestHash}`),
      el('div', 'text-purple-200 truncate', `Goldenhook LIFO: ${snap.goldenhookTop}`),
      el(
        'div',
        snap.authenticated ? 'text-amber-200 truncate' : 'text-slate-400 truncate',
        `Personal Wallet: ${snap.operatorWallet}`
      ),
      el('div', 'text-slate-400 truncate', `Clean Peer Anchor: ${snap.cleanPeerWallet}`),
      el(
        'div',
        'text-sky-300',
        `WS Channel: ${snap.wsConnected ? 'LOCKED (/ws/quine-backup)' : 'HTTP Fallback'} · Active Port P${snap.activePort}`
      )
    );
    if (snap.errorLoc) {
      oasisDigestGrid.append(el('div', 'text-rose-300 truncate', `Quarantined Error Loc: ${snap.errorLoc}`));
    }
  }

  // =========================================================================
  // 3. GSAP TRANSITION INTO & OUT OF GAIA OASIS
  // =========================================================================
  function enter(): void {
    if (active || transitioning) return;
    transitioning = true;
    active = true;
    holdElapsedSec = 0;
    pointerHolding = false;
    reticleOverlay.classList.add('hidden');
    (window as any).__gaiaOasisActive = true;

    const completeArrival = () => {
      masterGroup.visible = false;
      if (celestialGroup) celestialGroup.visible = false;
      oasisGroup.visible = true;
      scene.background = new THREE.Color(0x041226);
      if (scene.fog) {
        scene.fog.color.setHex(0x041226);
        scene.fog.density = 0.0085;
      }
      camera.rotation.order = 'XYZ';
      camera.lookAt(_lookAtTarget);
      oasisHud.classList.remove('hidden');
      syncOasisDigestHud();
      transitioning = false;
    };

    if (gsapLib && !prefersReducedMotion) {
      // Phase 1 dive toward 0.0.0.0, reveal Oasis, settle at seashore overlook
      const tl = gsapLib.timeline();
      tl.to(camera.position, {
        x: 0,
        y: 0.4,
        z: 1.4,
        duration: 0.85,
        ease: 'power2.in',
        onUpdate: () => camera.lookAt(0, 0, 0),
        onComplete: () => {
          masterGroup.visible = false;
          if (celestialGroup) celestialGroup.visible = false;
          oasisGroup.visible = true;
          scene.background = new THREE.Color(0x041226);
          if (scene.fog) {
            scene.fog.color.setHex(0x041226);
            scene.fog.density = 0.0085;
          }
        },
      }).to(camera.position, {
        x: 0,
        y: 6.4,
        z: 27.5,
        duration: 1.35,
        ease: 'power3.out',
        onUpdate: () => camera.lookAt(_lookAtTarget),
        onComplete: completeArrival,
      });
    } else {
      camera.position.set(0, 6.4, 27.5);
      completeArrival();
    }
  }

  function exit(): void {
    if (!active || transitioning) return;
    transitioning = true;
    oasisHud.classList.add('hidden');

    const finishExit = () => {
      oasisGroup.visible = false;
      masterGroup.visible = true;
      if (celestialGroup) celestialGroup.visible = true;
      scene.background = new THREE.Color(origBgHex);
      if (scene.fog) {
        scene.fog.color.setHex(origFogHex);
        scene.fog.density = origFogDensity;
      }
      camera.rotation.order = 'YXZ';
      onResetCamera?.();
      active = false;
      transitioning = false;
      (window as any).__gaiaOasisActive = false;
    };

    if (gsapLib && !prefersReducedMotion) {
      gsapLib.to(camera.position, {
        x: 0,
        y: 1.8,
        z: 13.5,
        duration: 1.05,
        ease: 'power2.inOut',
        onUpdate: () => camera.lookAt(0, 0, 0),
        onComplete: finishExit,
      });
    } else {
      camera.position.set(0, 1.8, 13.5);
      finishExit();
    }
  }

  // Controls
  btnHoldPortal.addEventListener('pointerdown', () => {
    pointerHolding = true;
  });
  window.addEventListener('pointerup', () => {
    pointerHolding = false;
  });
  btnDirectPortal.addEventListener('click', () => enter());
  btnExitOasis.addEventListener('click', () => exit());

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && active && !transitioning) {
      exit();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  // Register global triggers
  (window as any).__gaiaEnterOasisPortal = enter;
  (window as any).__gaiaExitOasisPortal = exit;

  // =========================================================================
  // 4. PER-FRAME UPDATE (CALLED FROM index.html animate())
  // =========================================================================
  function update(dt: number): void {
    const safeDt = Math.min(0.1, Math.max(0.001, dt));

    if (!active && !transitioning) {
      // Check alignment with 0.0.0.0 (originTarget)
      if (originTarget) {
        originTarget.getWorldPosition(_worldOrigin);
      } else {
        _worldOrigin.set(0, 0, 0);
      }
      _projVec.copy(_worldOrigin).project(camera);

      const inFront = _projVec.z > -1 && _projVec.z < 1;
      const centerDist = Math.hypot(_projVec.x, _projVec.y);
      const isFocused = inFront && centerDist < 0.28;

      if (isFocused) {
        reticleOverlay.classList.remove('hidden');
        const holdingSpace = Boolean(keysPressed[' '] || keysPressed['space'] || pointerHolding);
        if (holdingSpace) {
          holdElapsedSec = Math.min(HOLD_TARGET_SEC, holdElapsedSec + safeDt);
        } else {
          holdElapsedSec = Math.max(0, holdElapsedSec - safeDt * 1.8);
        }
        const pct = holdElapsedSec / HOLD_TARGET_SEC;
        fgCircle.setAttribute('stroke-dashoffset', String(circumference * (1 - pct)));
        reticleSub.textContent = holdingSpace
          ? `Engaging 0.0.0.0 Tunnel… ${holdElapsedSec.toFixed(1)}s / 6.0s`
          : `Hold [SPACE] 6.0s -> Island of GAIA Oasis (${holdElapsedSec.toFixed(1)}s)`;

        if (holdElapsedSec >= HOLD_TARGET_SEC) {
          enter();
        }
      } else {
        holdElapsedSec = Math.max(0, holdElapsedSec - safeDt * 2.5);
        fgCircle.setAttribute('stroke-dashoffset', String(circumference));
        reticleOverlay.classList.add('hidden');
      }
      return;
    }

    if (!oasisGroup.visible) return;

    oasisTime += safeDt;

    // 1. Animate seashore windstorm waves
    for (let i = 0; i < oceanPosAttr.count; i++) {
      const vx = oceanPosAttr.getX(i);
      const vz = oceanPosAttr.getZ(i);
      const dist = Math.hypot(vx, vz);
      const wave =
        Math.sin(vx * 0.22 + oasisTime * 2.1) * 0.42 +
        Math.cos(vz * 0.18 - oasisTime * 1.7) * 0.36;
      const dampen = dist < 13.5 ? 0.15 : 1.0;
      oceanPosAttr.setY(i, oceanBaseY[i] + wave * dampen);
    }
    oceanPosAttr.needsUpdate = true;
    oceanGeo.computeVertexNormals();

    // 2. Windstorm spray drift
    sprayPoints.rotation.y += safeDt * 0.12;

    // 3. Circular clock sweep (21.184 ms harmonic scaled speed)
    picosecondPivot.rotation.y = -oasisTime * 0.471;

    // 4. Winged Serpent smooth flight through Torus Hula-Hoops
    const t = oasisTime * 0.48;
    const dx = Math.sin(t) * 14.5;
    const dy = 7.0 + Math.sin(t * 2) * 2.3;
    const dz = Math.cos(t) * 11.5;
    dragonGroup.position.set(dx, dy, dz);

    const tNext = t + 0.05;
    _dragonNext.set(
      Math.sin(tNext) * 14.5,
      7.0 + Math.sin(tNext * 2) * 2.3,
      Math.cos(tNext) * 11.5
    );
    dragonGroup.lookAt(_dragonNext);
    const flap = Math.sin(oasisTime * 7.5) * 0.58;
    leftWingPivot.rotation.z = flap;
    rightWingPivot.rotation.z = -flap;

    // 5. Four Orbiting Moons + Color Ropes -> Geodesically Mutating Prisms
    for (let i = 0; i < moons.length; i++) {
      const cfg = moonConfigs[i];
      const ang = oasisTime * 0.42 + cfg.phase;
      const mx = Math.cos(ang) * 14.2;
      const my = 12.2 + Math.sin(oasisTime * 1.3 + i) * 1.25;
      const mz = Math.sin(ang) * 14.2;
      moons[i].position.set(mx, my, mz);

      const prism = prisms[i];
      const pulse = 1.0 + 0.24 * Math.sin(oasisTime * 2.6 + i * 1.4);
      prism.scale.set(pulse, 1.0 / Math.sqrt(pulse), pulse);
      prism.rotation.y += safeDt * 0.9;
      prism.rotation.x += safeDt * 0.45;

      const rPos = ropes[i].geometry.attributes.position;
      rPos.setXYZ(0, mx, my, mz);
      rPos.setXYZ(1, prism.position.x, prism.position.y, prism.position.z);
      rPos.needsUpdate = true;
    }

    // 6. Central Shrine rotation + gentle camera orbit around the Oasis
    shrinePillar.rotation.y += safeDt * 0.7;
    shrinePillar.position.y = 2.3 + Math.sin(oasisTime * 1.8) * 0.25;

    if (!transitioning) {
      const camAng = oasisTime * 0.08;
      camera.position.set(Math.sin(camAng) * 27.5, 6.4 + Math.sin(oasisTime * 0.35) * 0.8, Math.cos(camAng) * 27.5);
      camera.lookAt(_lookAtTarget);
    }

    // Periodic Eye of Sumahale HUD refresh (every 1s)
    const now = performance.now();
    if (now - lastHudSyncAt > 1000) {
      lastHudSyncAt = now;
      syncOasisDigestHud();
    }
  }

  function dispose(): void {
    window.removeEventListener('keydown', onKeyDown);
    reticleOverlay.remove();
    oasisHud.remove();
  }

  return {
    isActive: () => active,
    isTransitioning: () => transitioning,
    enter,
    exit,
    update,
    dispose,
  };
}
