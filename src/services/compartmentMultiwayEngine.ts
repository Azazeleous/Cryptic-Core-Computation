/**
 * Continuous Compartment Dynamics & Multiway String Rewriting Engine
 * Implements C(t) pool backpressure models and Fibonacci/Lindenmayer multiway causal graph expansion.
 */

export interface CompartmentResult {
  status: string;
  pool: number;
  steadyState: number;
  equation: string;
  params: { C0: number; O: number; lambda: number; t: number };
}

export interface MultiwayBranch {
  position: number;
  rule: string;
  state: string;
}

export interface MultiwayStepResult {
  status: string;
  initialState: string;
  branches: MultiwayBranch[];
}

export interface MultiwayLayer {
  step: number;
  uniqueStates: number;
  totalEdges: number;
  states: string[];
  edges: Array<MultiwayBranch & { from: string }>;
}

export function computeCompartment(c0: number, inflow: number, lam: number, t: number): CompartmentResult {
  const pool = lam === 0 ? c0 + inflow * t : c0 * Math.exp(-lam * t) + (inflow / lam) * (1 - Math.exp(-lam * t));
  return {
    status: 'computed',
    pool,
    steadyState: lam !== 0 ? inflow / lam : Infinity,
    equation: 'C(t)=C0 exp(-lambda t)+O(1-exp(-lambda t))/lambda',
    params: { C0: c0, O: inflow, lambda: lam, t },
  };
}

export function stepMultiway(state: string, rules: Record<string, string>): MultiwayStepResult {
  const branches: MultiwayBranch[] = [];
  for (let pos = 0; pos < state.length; pos++) {
    const ch = state[pos];
    if (rules[ch]) {
      const rhs = rules[ch];
      const nextState = state.slice(0, pos) + rhs + state.slice(pos + 1);
      branches.push({
        position: pos,
        rule: `${ch}→${rhs}`,
        state: nextState,
      });
    }
  }
  return {
    status: 'computed',
    initialState: state,
    branches,
  };
}

export function evolveMultiway(initialState: string, rules: Record<string, string>, steps: number): MultiwayLayer[] {
  let frontier = new Set<string>([initialState]);
  const history: MultiwayLayer[] = [];

  for (let step = 1; step <= steps; step++) {
    const edges: Array<MultiwayBranch & { from: string }> = [];
    const nextFrontier = new Set<string>();
    const sortedFrontier = Array.from(frontier).sort();

    for (const s of sortedFrontier) {
      const res = stepMultiway(s, rules);
      for (const b of res.branches) {
        edges.push({ from: s, ...b });
        nextFrontier.add(b.state);
      }
    }
    frontier = nextFrontier;
    const sortedStates = Array.from(frontier).sort();
    history.push({
      step,
      uniqueStates: frontier.size,
      totalEdges: edges.length,
      states: sortedStates,
      edges,
    });
  }
  return history;
}
