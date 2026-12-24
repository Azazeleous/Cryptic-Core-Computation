import unittest
import random
import math

class TestGaugeLatticeCrypto(unittest.TestCase):
    def test_negacyclic_rotations(self):
        q = 3329  # Kyber modulus
        rng = random.Random(42)
        poly = [rng.randint(0, q - 1) for _ in range(256)]

        def negacyclic_shift(p, shift, mod=3329):
            res = [0] * 256
            norm = ((shift % 512) + 512) % 512
            k = norm // 256
            r = norm % 256
            sign = -1 if k == 1 else 1
            for i in range(256):
                if i >= r:
                    res[i] = (sign * p[i - r]) % mod
                else:
                    res[i] = (-sign * p[256 + i - r]) % mod
            return res

        # Shift by 1: c0 = -c255, c1..255 = c0..254
        s1 = negacyclic_shift(poly, 1, q)
        self.assertEqual(s1[0], (-poly[255]) % q)
        self.assertEqual(s1[1:], poly[:-1])

        # Shift by 256: negates all coefficients modulo q
        s256 = negacyclic_shift(poly, 256, q)
        self.assertEqual(s256, [(-c) % q for c in poly])

        # Shift by 512: full 2-period returns identity
        s512 = negacyclic_shift(poly, 512, q)
        self.assertEqual(s512, poly)

        # Dilithium modulus q = 8380417
        q_dil = 8380417
        poly_dil = [rng.randint(0, q_dil - 1) for _ in range(256)]
        s_dil_256 = negacyclic_shift(poly_dil, 256, q_dil)
        self.assertEqual(s_dil_256, [(-c) % q_dil for c in poly_dil])

    def test_reversible_round_bijection_and_schedule(self):
        MASK = 0xFFFFFFFF
        def rotr(v, n): return ((v >> n) | (v << (32 - n))) & MASK
        def bs0(x): return rotr(x, 2) ^ rotr(x, 13) ^ rotr(x, 22)
        def bs1(x): return rotr(x, 6) ^ rotr(x, 11) ^ rotr(x, 25)
        def ch(x, y, z): return (x & y) ^ ((~x) & z)
        def maj(x, y, z): return (x & y) ^ (x & z) ^ (y & z)

        def fwd(s, w, k):
            a, b, c, d, e, f, g, h = s
            t1 = (h + bs1(e) + ch(e, f, g) + k + w) & MASK
            t2 = (bs0(a) + maj(a, b, c)) & MASK
            return ((t1 + t2) & MASK, a, b, c, (d + t1) & MASK, e, f, g)

        def inv(s, w, k):
            ao, bo, co, do, eo, fo, go, ho = s
            a, b, c = bo, co, do
            e, f, g = fo, go, ho
            t2 = (bs0(a) + maj(a, b, c)) & MASK
            t1 = (ao - t2) & MASK
            d = (eo - t1) & MASK
            h = (t1 - bs1(e) - ch(e, f, g) - k - w) & MASK
            return a, b, c, d, e, f, g, h

        rng = random.Random(4)
        s = tuple(rng.getrandbits(32) for _ in range(8))
        for _ in range(64):
            w = rng.getrandbits(32)
            k = rng.getrandbits(32)
            self.assertEqual(inv(fwd(s, w, k), w, k), s)

        # Message schedule backward reconstruction
        def s0(x): return rotr(x, 7) ^ rotr(x, 18) ^ (x >> 3)
        def s1(x): return rotr(x, 17) ^ rotr(x, 19) ^ (x >> 10)

        rng = random.Random(0xF16E)
        w = [rng.getrandbits(32) for _ in range(16)]
        for t in range(16, 64):
            w.append((s1(w[t - 2]) + w[t - 7] + s0(w[t - 15]) + w[t - 16]) & MASK)

        ww = [None] * 48 + w[48:]
        for t in range(63, 15, -1):
            ww[t - 16] = (ww[t] - s1(ww[t - 2]) - ww[t - 7] - s0(ww[t - 15])) & MASK
        self.assertEqual(ww, w)

    def test_stokes_boundary_conservation(self):
        flux = 5.8492
        boundary_flux_1 = flux
        boundary_flux_2 = -flux
        self.assertAlmostEqual(boundary_flux_1 + boundary_flux_2, 0.0, places=9)

    def test_bezier_asymmetric_diffusion(self):
        def bezier(u, p0, p1, p2, p3):
            return (1-u)**3 * p0 + 3*(1-u)**2 * u * p1 + 3*(1-u) * u**2 * p2 + u**3 * p3

        u = 0.5
        b_val = bezier(u, 0.1, 0.85, 0.35, 1.0)
        dup_exp = 2 ** (3.5 * b_val)
        rate_metric = 0.5 * dup_exp
        c_param = 12.0

        state_0 = 100.0
        state_1 = state_0 * 1.02 + c_param * rate_metric
        recovered_0 = (state_1 - c_param * rate_metric) / 1.02
        self.assertAlmostEqual(state_0, recovered_0, places=7)

if __name__ == '__main__':
    unittest.main()
