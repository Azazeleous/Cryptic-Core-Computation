import numpy as np
from qiskit import qasm3
from qiskit.quantum_info import Statevector

QASM3_SOURCE = """OPENQASM 3.0;
include "stdgates.inc";

qubit[4] q;
qubit[1] p;

bit[4] c;
bit[1] c_parity;

h q[0];
h q[1];
h q[2];
h q[3];

for int k in [0:2] {
    x q[1];
    x q[3];

    ctrl(3) @ z q[0], q[1], q[2], q[3];

    x q[1];
    x q[3];

    h q[0];
    h q[1];
    h q[2];
    h q[3];

    x q[0];
    x q[1];
    x q[2];
    x q[3];

    ctrl(3) @ z q[0], q[1], q[2], q[3];

    x q[0];
    x q[1];
    x q[2];
    x q[3];

    h q[0];
    h q[1];
    h q[2];
    h q[3];
}

cx q[0], p[0];
cx q[1], p[0];
cx q[2], p[0];
cx q[3], p[0];

c = measure q;
c_parity = measure p;
"""


def verify_qasm3_circuit(shots: int = 10000, seed: int = 42, iterations: int = 2) -> dict:
    source = QASM3_SOURCE.replace("for int k in [0:2]", f"for int k in [0:{iterations}]")
    qc = qasm3.loads(source)

    qc_unitary = qc.remove_final_measurements(inplace=False)
    sv = Statevector.from_instruction(qc_unitary)
    probs = sv.probabilities_dict()

    print("=== 1. EXACT STATEVECTOR VERIFICATION (q[0]q[1]q[2]q[3] | p[0]) ===")
    for bitstr_le, prob in sorted(probs.items(), key=lambda item: item[1], reverse=True):
        if prob < 1e-6:
            continue
        # Qiskit orders qubits right-to-left: p[0] q[3] q[2] q[1] q[0]
        p_bit = bitstr_le[0]
        q_be = bitstr_le[1:][::-1]  # Convert to q[0]q[1]q[2]q[3]
        amp = sv.data[int(bitstr_le, 2)]
        marker = " <-- TARGET |0101⟩" if q_be == "0101" else ""
        print(
            f"  q={q_be} | p[0]={p_bit} | amp={amp.real:+.6f}{amp.imag:+.6f}j | "
            f"prob={prob * 100:8.4f}%{marker}"
        )

    rng = np.random.default_rng(seed)
    basis_states = list(probs.keys())
    weights = np.array([probs[k] for k in basis_states], dtype=np.float64)
    weights /= weights.sum()
    sampled_indices = rng.choice(len(basis_states), size=shots, p=weights)

    counts: dict[str, int] = {}
    parity_errors = 0
    for idx in sampled_indices:
        bitstr_le = basis_states[idx]
        p_bit = int(bitstr_le[0])
        q_be = bitstr_le[1:][::-1]
        expected_parity = sum(int(b) for b in q_be) & 1
        if p_bit != expected_parity:
            parity_errors += 1
        key = f"c={q_be} c_parity={p_bit}"
        counts[key] = counts.get(key, 0) + 1

    print(f"\n=== 2. LOCAL SHOT SAMPLING ({shots} SHOTS) ===")
    for label, count in sorted(counts.items(), key=lambda item: item[1], reverse=True)[:5]:
        print(f"  {label} : {count:5d} ({count / shots * 100:6.2f}%)")

    print("\n=== 3. PARITY INVARIANT CHECK ===")
    print(f"  Total Parity Mismatches (p[0] != q[0]^q[1]^q[2]^q[3]): {parity_errors}")
    return {"counts": counts, "parity_errors": parity_errors}


if __name__ == "__main__":
    verify_qasm3_circuit()
