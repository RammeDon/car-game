"""The body surfaces: lower body and greenhouse as smooth spline sheets for the left half."""
import numpy as np, math
from carlib import *

WB, TRACK, RW = 1.27, 1.54, 0.322  # half wheelbase, track, tyre radius
lerp = np.interp
# ---- Lower body: ribs around the car from the front centre to the rear centre ----
PLAN = np.array([(2.215, 0), (2.21, .22), (2.185, .45), (2.10, .655), (1.95, .785), (1.76, .840), (1.53, .858), (1.27, .868), (1.00, .868), (.70, .862), (.35, .862), (0, .864), (-.35, .866), (-.70, .868), (-1.00, .872), (-1.27, .875), (-1.55, .868), (-1.80, .845), (-2.02, .785), (-2.155, .66), (-2.215, .46), (-2.235, .24), (-2.24, 0)])
SIDE = [(.180, .16), (.190, .055), (.25, .028), (.37, .014), (.50, .004), (.60, .000), (.69, .005), (.752, .024), (.812, .036), (.872, .054), (.905, .092)]
FRONT = [(.165, .20), (.175, .060), (.235, .018), (.33, .000), (.43, .004), (.515, .018), (.575, .050), (.630, .070), (.672, .092), (.712, .125), (.738, .190)]
REAR = [(.215, .20), (.225, .075), (.29, .020), (.39, .002), (.49, .000), (.575, .014), (.640, .058), (.735, .066), (.850, .070), (.945, .074), (.982, .115)]
SHOULDER = ([-2.1, -1.8, -1.27, -.7, 0, .7, 1.0, 1.27, 1.55, 1.8, 2.0], [.985, .978, .958, .932, .915, .905, .880, .848, .808, .770, .742])
CENTRE = ([-2.2, -2.0, -1.7, -1.5, -1.2, -.5, .3, .78, 1.0, 1.27, 1.5, 1.75, 1.95, 2.1], [.992, 1.004, 1.008, 1.004, .99, .96, .96, .958, .938, .902, .868, .822, .778, .74])
XC = [1.80, 1.79, 1.762, 1.715, 1.645, 1.555, 1.41, 1.21, .975, .70, .35, 0, -.35, -.70, -1.0, -1.25, -1.47, -1.63, -1.76, -1.85, -1.905, -1.935, -1.945]

def body_ctrl():
    n = len(PLAN); d = np.gradient(PLAN, axis=0); d[0] = (0, 1); d[-1] = (0, -1); nr = np.stack([d[:, 1], -d[:, 0]], 1); nr /= np.linalg.norm(nr, axis=1, keepdims=True); C = []
    for k in range(n):
        x, y = PLAN[k]; wf = lerp(k, [2, 3, 4, 5, 6], [1, .9, .5, .14, 0]); wr = lerp(k, [16, 17, 18, 19, 20], [0, .14, .5, .9, 1]); ws = 1 - wf - wr; zs = lerp(x, *SHOULDER); rib = []
        for (zS, iS), (zF, iF), (zR, iR) in zip(SIDE, FRONT, REAR):
            if zS > .6: zS = .6 + (zS - .6) * (zs - .6) / (.905 - .6)
            z, i = zS * ws + zF * wf + zR * wr, iS * ws + iF * wf + iR * wr; rib.append((x - nr[k, 0] * i, y - nr[k, 1] * i, z))
        a = np.array(rib[-1]); e = np.array([XC[k], 0, lerp(XC[k], *CENTRE)])
        for f in (.10, .28, .52, .77, 1.0): g = 1 - (1 - f) ** 2.1; rib.append((a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f, a[2] + (e[2] - a[2]) * g))
        C.append(rib)
    return np.array(C)

# ---- Greenhouse ----
GB = np.array([(.86, 0, .945), (.85, .26, .942), (.805, .50, .932), (.715, .672, .915), (.55, .742, .905), (.25, .770, .905), (-.15, .778, .915), (-.55, .776, .926), (-.95, .764, .940), (-1.27, .735, .955), (-1.50, .650, .968), (-1.60, .48, .978), (-1.64, .24, .984), (-1.65, 0, .986)])
GT = np.array([(.03, 0, 1.372), (.025, .21, 1.370), (.005, .39, 1.360), (-.035, .515, 1.342), (-.10, .566, 1.328), (-.22, .582, 1.328), (-.40, .586, 1.328), (-.58, .582, 1.324), (-.76, .570, 1.314), (-.90, .546, 1.304), (-.99, .475, 1.304), (-1.04, .345, 1.312), (-1.06, .175, 1.320), (-1.065, 0, 1.322)])
ROOF = ([-1.07, -.9, -.7, -.45, -.2, .03], [1.322, 1.383, 1.418, 1.432, 1.418, 1.372])
RC = [-.13, -.135, -.15, -.18, -.22, -.29, -.42, -.56, -.68, -.77, -.83, -.86, -.875, -.88]
def green_ctrl():
    C = []
    for b, t, xc in zip(GB, GT, RC):
        o = np.array([b[0] - t[0], b[1] - t[1], 0]); o[0] *= .55; o = o / (np.linalg.norm(o) + 1e-9); rib = [b + (b - t) * .28]
        for f in (0, .22, .46, .70, .90, 1.0): rib.append(b + (t - b) * f + np.array([o[0], o[1], .35]) * .030 * math.sin(math.pi * min(1, f)))
        a = rib[-1]; e = np.array([xc, 0, lerp(xc, *ROOF)])
        for f in (.10, .26, .50, .75, 1.0): g = 1 - (1 - f) ** 2.2; rib.append(np.array([a[0] + (e[0] - a[0]) * f, a[1] + (e[1] - a[1]) * f, a[2] + (e[2] - a[2]) * g]))
        C.append(rib)
    return np.array(C)

def renormal(P):
    du, dv = np.gradient(P, axis=0), np.gradient(P, axis=1); N = np.cross(du, dv); l = np.linalg.norm(N, axis=-1, keepdims=True); return N / np.maximum(l, 1e-12)
def flare(P):
    """Widened arches: the skin swells around each wheel."""
    Q = P.copy(); side = smooth(.60, .78, P[..., 1]) * smooth(.14, .26, P[..., 2]); 
    for cx, amt in ((WB, .034), (-WB, .040)):
        r = np.hypot(P[..., 0] - cx, (P[..., 2] - RW) * 1.0); lobe = np.where(r < .40, 1, np.exp(-((r - .40) / .085) ** 2)); Q[..., 1] += side * amt * lobe * smooth(1.02, .80, P[..., 2])
    # Sill skirt between the wheels
    m = smooth(-.80, -.66, P[..., 0]) * smooth(.80, .66, P[..., 0]) * smooth(.36, .24, P[..., 2]) * smooth(.60, .78, P[..., 1]); Q[..., 1] += m * .022
    return Q
def sheet(ctrl, du, dv, disp=None, extra_v=()):
    nu, nv = ctrl.shape[:2]; tu = np.linspace(0, nu - 1, (nu - 1) * du + 1); tv = np.unique(np.r_[np.linspace(0, nv - 1, (nv - 1) * dv + 1), extra_v]); P, _ = surface(ctrl, tu, tv)
    if disp is not None: P = disp(P)
    P[0, :, 1] = 0; P[-1, :, 1] = 0; P[:, -1, 1] = 0
    # Mirror neighbours give a crease-free centre line
    m = np.array([1, -1, 1]); E = np.concatenate([P[1:2] * m, P, P[-2:-1] * m]); E = np.concatenate([E, E[:, -2:-1] * m], 1); N = renormal(E)[1:-1, :-1]; UV = np.stack(np.meshgrid(tu, tv, indexing='ij'), -1); return grid(P, N, UV)
