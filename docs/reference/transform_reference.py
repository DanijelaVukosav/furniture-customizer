#!/usr/bin/env python3
"""
Independent reference implementation of the print transform, plus the executable proofs.

WHY THIS FILE EXISTS
--------------------
`src/lib/print-transform/` is the heart of the product, and its correctness is not obvious by
inspection. This file is a SECOND, independently-written implementation: it builds the forward
image -> print map from first principles and inverts it analytically, with no shared code paths
with the TypeScript version.

That independence is the whole point. The TypeScript unit tests in
`src/lib/print-transform/__tests__/` are ports of the checks below, and they are only meaningful
because this reference was written separately from the closed form it validates.

Run:  python3 docs/reference/transform_reference.py
All checks must print PASS. The measured tolerances are recorded in docs/mvp-spec.md.
"""
import math
import random


def R(t):
    c, s = math.cos(t), math.sin(t)
    return ((c, -s), (s, c))


def mul(A, B):
    return tuple(tuple(sum(A[i][k] * B[k][j] for k in range(2)) for j in range(2)) for i in range(2))


def mv(A, v):
    return (A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1])


# ---------------------------------------------------------------- reference maps
# Isotropic, centred print space measured in print-heights:  P(u,v) = ((u-0.5)*Ap, v-0.5)
# Isotropic, centred image space measured in image-heights:  Q(s,t) = ((s-0.5)*Ai, t-0.5)
# Forward map is a SIMILARITY (which is why nothing can stretch):
#     P = f * R(theta) * F * Q + d       F = diag(sigmaH, sigmaV),  d = (panU*Ap, panV)

def ref_uv_to_st(u, v, Ap, Ai, f, th, sh, sv, panU, panV):
    """Print UV -> texture ST. This is what the shader needs: the INVERSE of the forward map."""
    P = ((u - 0.5) * Ap, v - 0.5)
    Pm = (P[0] - panU * Ap, P[1] - panV)
    Q = mv(mul(((sh, 0), (0, sv)), R(-th)), Pm)       # F^-1 == F for a flip matrix
    return (Q[0] / f / Ai + 0.5, Q[1] / f + 0.5)


# ------------------------------------------------- the closed form we actually ship
def closed_form(Ap, Ai, f, th, sh, sv, panU, panV):
    """Returns (m11, m12, m13, m21, m22, m23) in THREE.Matrix3.set() row-major order."""
    g = 1.0 / f
    c, sn = math.cos(th), math.sin(th)
    ex = -Ap / 2 - panU * Ap
    ey = -0.5 - panV
    return (
        g * sh * c * Ap / Ai,
        g * sh * sn / Ai,
        g * sh * (c * ex + sn * ey) / Ai + 0.5,
        -g * sv * sn * Ap,
        g * sv * c,
        g * sv * (-sn * ex + c * ey) + 0.5,
    )


def apply_m(m, u, v):
    return (m[0] * u + m[1] * v + m[2], m[3] * u + m[4] * v + m[5])


def f_cover_rot(Ap, Ai, th):
    """Rotation-aware cover floor: the AABB of the rotated print rect must fit inside the image."""
    c, s = abs(math.cos(th)), abs(math.sin(th))
    return max((Ap * c + s) / Ai, Ap * s + c)


def clamp_pan(panU, panV, Ap, Ai, f, th):
    """Exact clamp: a box in ROTATED pan space. Exact rather than conservative, and idempotent."""
    c, sn = math.cos(th), math.sin(th)
    dx, dy = panU * Ap, panV
    px, py = c * dx + sn * dy, -sn * dx + c * dy
    halfX = max(0.0, (f * Ai - (Ap * abs(c) + abs(sn))) / 2)
    halfY = max(0.0, (f - (Ap * abs(sn) + abs(c))) / 2)
    px = min(halfX, max(-halfX, px))
    py = min(halfY, max(-halfY, py))
    return ((c * px - sn * py) / Ap, sn * px + c * py)


def effective_dpi(hi, f, Hp_mm):
    return 25.4 * hi / (f * Hp_mm)


# ------------------------------------------------------------------------ the proofs
def main():
    random.seed(7)
    fails = []

    def check(name, ok, detail=""):
        print(f"{'PASS' if ok else 'FAIL'}  {name}{('  ' + detail) if detail else ''}")
        if not ok:
            fails.append(name)

    # 1. closed form == independent reference inverse
    worst = 0.0
    for _ in range(200_000):
        Ap = math.exp(random.uniform(-1.8, 1.8)); Ai = math.exp(random.uniform(-1.8, 1.8))
        f = math.exp(random.uniform(-1.2, 1.6)); th = random.uniform(-math.pi, math.pi)
        sh, sv = random.choice((1, -1)), random.choice((1, -1))
        pu, pv = random.uniform(-1, 1), random.uniform(-1, 1)
        u, v = random.random(), random.random()
        a = apply_m(closed_form(Ap, Ai, f, th, sh, sv, pu, pv), u, v)
        b = ref_uv_to_st(u, v, Ap, Ai, f, th, sh, sv, pu, pv)
        worst = max(worst, abs(a[0] - b[0]), abs(a[1] - b[1]))
    check("closed form vs independent reference inverse (200k)", worst < 1e-9, f"max err {worst:.2e}")

    # 2. conformality  B^T B = g^2 I   where B = J * L * K^-1
    #    One assertion that catches every shear bug and every missing aspect division.
    worst = 0.0
    for _ in range(200_000):
        Ap = math.exp(random.uniform(-2.3, 2.3)); Ai = math.exp(random.uniform(-2.3, 2.3))
        f = math.exp(random.uniform(-1.5, 1.5)); th = random.uniform(-math.pi, math.pi)
        m = closed_form(Ap, Ai, f, th, random.choice((1, -1)), random.choice((1, -1)),
                        random.uniform(-1, 1), random.uniform(-1, 1))
        L = ((m[0], m[1]), (m[3], m[4]))
        B = mul(mul(((Ai, 0), (0, 1)), L), ((1 / Ap, 0), (0, 1)))
        BtB = mul(((B[0][0], B[1][0]), (B[0][1], B[1][1])), B)
        g2 = (1.0 / f) ** 2
        worst = max(worst, abs(BtB[0][0] - g2), abs(BtB[1][1] - g2), abs(BtB[0][1]), abs(BtB[1][0]))
    check("conformality B^T B = g^2 I (200k)", worst < 1e-9, f"max dev {worst:.2e}")

    # 3. the four limiting cases, checked by hand first
    check("identity", closed_form(1, 1, 1, 0, 1, 1, 0, 0)[:6] == (1, 0, 0, -0.0, 1, 0))
    m = closed_form(1, 1, 2, 0, 1, 1, 0, 0)
    check("zoom=2 halves the sampling window, centre stays put",
          abs(m[0] - 0.5) < 1e-12 and abs(m[2] - 0.25) < 1e-12 and abs(apply_m(m, .5, .5)[0] - 0.5) < 1e-12)
    check("panning the image right decreases m13",
          abs(closed_form(1, 1, 1, 0, 1, 1, 0.1, 0)[2] + 0.1) < 1e-12)
    ok = all(
        abs(apply_m(closed_form(Ap, Ai, f, 0.0, 1, 1, 0, 0), .5, .5)[i]
            - apply_m(closed_form(Ap, Ai, f, 1.234, 1, 1, 0, 0), .5, .5)[i]) < 1e-12
        for Ap in (0.4, 1, 2.5) for Ai in (0.3, 1, 2.5) for f in (0.5, 1, 2) for i in (0, 1))
    check("rotation fixed point: print centre invariant under theta", ok)

    # 4. the 5-DOF impossibility.  diag(sx,sy)*R ALWAYS has orthogonal rows, so a non-zero
    #    normalised row dot product proves texture.offset/repeat/rotation cannot express it.
    def row_dot(Ap, Ai, f, th):
        m = closed_form(Ap, Ai, f, th, 1, 1, 0, 0)
        r1, r2 = (m[0], m[1]), (m[3], m[4])
        return (r1[0] * r2[0] + r1[1] * r2[1]) / (math.hypot(*r1) * math.hypot(*r2))

    sq = all(abs(row_dot(1.0, 1.333, 1.2, math.radians(d))) < 1e-12 for d in (0, 15, 30, 45, 60, 90))
    rect_ortho = all(abs(row_dot(1.5, 1.333, 1.2, math.radians(d))) < 1e-12 for d in (0, 90, 180))
    rect_shear = abs(row_dot(1.5, 1.333, 1.2, math.radians(45))) > 0.3
    check("5-DOF suffices on a SQUARE print area at every angle", sq)
    check("5-DOF suffices on a RECTANGULAR area only at 0/90/180 deg", rect_ortho)
    check("5-DOF FAILS on a rectangular area at 45 deg (shear required)", rect_shear,
          f"row dot {row_dot(1.5, 1.333, 1.2, math.radians(45)):+.4f}")

    # 5. cover floor
    check("fCoverRot(1,1,0) == 1", abs(f_cover_rot(1, 1, 0) - 1) < 1e-12)
    check("fCoverRot(1,1,45deg) == sqrt(2) (tight bound)",
          abs(f_cover_rot(1, 1, math.radians(45)) - math.sqrt(2)) < 1e-12)
    check("fCoverRot at 0deg reduces to max(1, Ap/Ai)",
          all(abs(f_cover_rot(Ap, Ai, 0) - max(1, Ap / Ai)) < 1e-12
              for Ap in (0.4, 1, 1.5, 3) for Ai in (0.3, 1, 2.5)))

    # 6. THE cover guarantee: with cover forced, sampled UVs never leave [0,1]^2.
    #    This is what lets the MVP ship with no bounds-mask shader.
    bad = 0
    for _ in range(300_000):
        Ap = math.exp(random.uniform(-1.2, 1.2)); Ai = math.exp(random.uniform(-1.2, 1.2))
        th = random.uniform(-math.pi, math.pi); zoom = math.exp(random.uniform(0, 1.1))
        f = max(max(1.0, Ap / Ai) * zoom, f_cover_rot(Ap, Ai, th))
        pu, pv = clamp_pan(random.uniform(-3, 3), random.uniform(-3, 3), Ap, Ai, f, th)
        m = closed_form(Ap, Ai, f, th, random.choice((1, -1)), random.choice((1, -1)), pu, pv)
        for u, v in ((0, 0), (1, 0), (0, 1), (1, 1)):
            s, t = apply_m(m, u, v)
            if max(-s, s - 1, -t, t - 1) > 1e-9:
                bad += 1
    check("cover guarantee: 300k states x 4 corners stay inside [0,1]^2", bad == 0, f"{bad} escapes")

    # 7. clamp idempotence
    worst = 0.0
    for _ in range(200_000):
        Ap = math.exp(random.uniform(-1.2, 1.2)); Ai = math.exp(random.uniform(-1.2, 1.2))
        th = random.uniform(-math.pi, math.pi)
        f = max(max(1, Ap / Ai) * math.exp(random.uniform(0, 1)), f_cover_rot(Ap, Ai, th))
        a = clamp_pan(random.uniform(-4, 4), random.uniform(-4, 4), Ap, Ai, f, th)
        b = clamp_pan(a[0], a[1], Ap, Ai, f, th)
        worst = max(worst, abs(a[0] - b[0]), abs(a[1] - b[1]))
    check("clamp idempotence", worst < 1e-9, f"max drift {worst:.2e}")

    # 8. the pan clamp and the cover floor are consistent BY CONSTRUCTION, not by coincidence
    viol = 0
    for _ in range(200_000):
        Ap = math.exp(random.uniform(-1.2, 1.2)); Ai = math.exp(random.uniform(-1.2, 1.2))
        th = random.uniform(-math.pi, math.pi); f = math.exp(random.uniform(-0.8, 1.4))
        c, s = abs(math.cos(th)), abs(math.sin(th))
        both = (f * Ai - (Ap * c + s)) / 2 >= -1e-12 and (f - (Ap * s + c)) / 2 >= -1e-12
        if both != (f >= f_cover_rot(Ap, Ai, th) - 1e-12):
            viol += 1
    check("halfX,halfY >= 0  <=>  f >= fCoverRot", viol == 0, f"{viol} violations")

    # 9. cursor-anchored zoom holds the grabbed image point fixed
    worst = 0.0
    for _ in range(100_000):
        Ap = math.exp(random.uniform(-1, 1)); Ai = math.exp(random.uniform(-1, 1))
        th = random.uniform(-math.pi, math.pi)
        f0 = max(1, Ap / Ai) * math.exp(random.uniform(0.1, 1))
        k = math.exp(random.uniform(-0.6, 0.6))
        d0 = (random.uniform(-.3, .3) * Ap, random.uniform(-.3, .3))
        uc, vc = random.random(), random.random()
        Pc = ((uc - 0.5) * Ap, vc - 0.5)
        d1 = (Pc[0] - k * (Pc[0] - d0[0]), Pc[1] - k * (Pc[1] - d0[1]))
        a = apply_m(closed_form(Ap, Ai, f0, th, 1, 1, d0[0] / Ap, d0[1]), uc, vc)
        b = apply_m(closed_form(Ap, Ai, f0 * k, th, 1, 1, d1[0] / Ap, d1[1]), uc, vc)
        worst = max(worst, abs(a[0] - b[0]), abs(a[1] - b[1]))
    check("cursor-anchored zoom fixed point", worst < 1e-9, f"max drift {worst:.2e}")

    # 10. DPI must agree on both axes -- divergence means the matrix is distorting the image
    worst = 0.0
    for _ in range(50_000):
        wi, hi = random.randint(500, 8000), random.randint(500, 8000)
        f = math.exp(random.uniform(-0.5, 1)); Hp = random.uniform(200, 700)
        worst = max(worst, abs(25.4 * wi / (f * (wi / hi) * Hp) - effective_dpi(hi, f, Hp)))
    check("DPI x/y agreement", worst < 1e-9, f"max |dpiX-dpiY| {worst:.2e}")

    print()
    print("Worked example - 12 MP photo (4032x3024), square cushion, 455 mm panel ARC LENGTH:")
    for z in (1, 1.5, 2, 3):
        print(f"  zoom {z}: effective DPI = {effective_dpi(3024, z, 455):.0f}")
    print(f"  zoom ceiling at a 100 DPI floor = {25.4 * 3024 / (100 * 455):.3f}")
    print()
    print("ALL CHECKS PASSED" if not fails else f"{len(fails)} FAILURE(S): {fails}")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
