"""Fewer triangles for a smooth cut surface: vertices are merged into a neighbour wherever the surface stays the same to the eye."""
import math
import numpy as np
import carlib
from carlib import Soup, fix

def add(name, soup, mat, uv=None): return carlib.add(name, fix(soup), mat, uv)     # every face turned to agree with its normals

def simplify(s, angle=5.0, dev=.0004, longest=.15, light=.7, rounds=60, line_of=None, seams=False):
    """angle: how far a face may lean away from the true normals at its corners. dev: how far an outline may move, in metres. seams: uv jumps inside the surface are kept as they are."""
    if len(s) < 8: return s
    key = np.round(s.P.reshape(-1, 3) / 2e-6).astype(np.int64); place = key; key = np.c_[key, np.round(s.U.reshape(-1, 2) * 1e5).astype(np.int64)] if seams else key; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P, N, U = s.P.reshape(-1, 3)[first], s.N.reshape(-1, 3)[first], s.U.reshape(-1, 2)[first]; F = inv.reshape(-1, 3)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; n = len(P); drift = np.zeros(n); cosA = math.cos(math.radians(angle)); cosB = math.cos(math.radians(light)); rng = np.random.default_rng(1)
    held = np.zeros(n, bool)
    if seams: _, i, c = np.unique(place[first], axis=0, return_inverse=True, return_counts=True); held = c[i.ravel()] > 1
    line = line_of(U) if line_of else np.full(n, -1)   # points on a crease may only move along it
    def lean(F): # smallest cosine between the face and its corner normals, and shape quality
        a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; g = np.cross(b - a, c - a); A = np.linalg.norm(g, axis=1); d = ((g / (A[:, None] + 1e-15))[:, None] * N[F]).sum(-1).min(1); l = np.maximum(np.maximum(((a - b) ** 2).sum(1), ((b - c) ** 2).sum(1)), ((c - a) ** 2).sum(1)); return d, A / (l + 1e-15), np.sqrt(l)
    for it in range(rounds):
        E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); Eu, cnt = np.unique(E, axis=0, return_counts=True); bd = np.zeros(n, bool); be = Eu[cnt == 1]; bd[be.ravel()] = True; nb = np.bincount(be.ravel(), minlength=n); le = Eu[(line[Eu[:, 0]] >= 0) & (line[Eu[:, 0]] == line[Eu[:, 1]])]; nl = np.bincount(le.ravel(), minlength=n); lv = line >= 0
        # candidates (v -> w): inner vertices along any edge, outline vertices only along the outline where it is straight
        both = np.concatenate([np.c_[Eu, cnt], np.c_[Eu[:, ::-1], cnt]]); v, w, c = both.T; L = np.linalg.norm(P[v] - P[w], axis=1); ok = (~bd[v]) | ((c == 1) & (nb[v] == 2)); ok &= (L < longest) & (line[v] != -2) & ~held[v] & (~lv[v] | ((line[v] == line[w]) & (nl[v] == 2) & ~bd[v]))
        # neighbours along the outline or crease
        o1, o2 = np.full(n, -1), np.full(n, -1); ce = np.concatenate([be, le[~bd[le[:, 0]] | ~bd[le[:, 1]]]]); a, b = np.concatenate([ce, ce[:, ::-1]]).T; m_ = bd[a] & ~bd[b]; a, b = a[~m_], b[~m_]; order = np.argsort(a, kind='stable'); a, b = a[order], b[order]; st = np.r_[True, a[1:] != a[:-1]]; o1[a[st]] = b[st]; en = np.r_[a[1:] != a[:-1], True]; o2[a[en]] = b[en]
        q = np.flatnonzero(ok & (bd[v] | lv[v])); other = np.where(o1[v[q]] == w[q], o2[v[q]], o1[v[q]]); d = P[other] - P[w[q]]; ld = np.linalg.norm(d, axis=1) + 1e-12; off = np.linalg.norm(np.cross(P[v[q]] - P[w[q]], d), axis=1) / ld + drift[v[q]]; along = ((P[v[q]] - P[w[q]]) * d).sum(1) / ld ** 2
        mid = (np.abs(P[v[q], 1]) < 1e-6) != (np.abs(P[w[q], 1]) < 1e-6); ok[q[(off > dev) | (along < 0) | (along > 1) | (mid & bd[v[q]])]] = False
        v, w, L = v[ok], w[ok], L[ok]; cost = L * (1 + .25 * rng.random(len(L))) * (1 + 12 * (1 - (N[v] * N[w]).sum(1)))
        # best target per vertex: try the shortest few
        k = np.argsort(cost); v, w, cost = v[k], w[k], cost[k]; _, fi = np.unique(v, return_index=True); pick = np.zeros(len(v), bool); pick[fi] = True
        if it % 2: # every other round try a random neighbour instead, so that nothing gets stuck
            k = rng.permutation(len(v)); v, w, cost = v[k], w[k], cost[k]; _, fi = np.unique(v, return_index=True); pick = np.zeros(len(v), bool); pick[fi] = True
        v, w, cost = v[pick], w[pick], cost[pick]; tgt = np.full(n, -1); tgt[v] = w; cst = np.full(n, np.inf); cst[v] = cost
        # test each collapse on the ring of faces round v
        fi, co = np.nonzero(tgt[F] >= 0); vv = F[fi, co]; ww = tgt[vv]; gone = (F[fi] == ww[:, None]).any(1); G = F[fi].copy(); G[np.arange(len(G)), co] = ww; d0, q0, _l = lean(F[fi]); d1, q1, l1 = lean(G); worst = np.full(n, 1.); np.minimum.at(worst, vv, d0); wq = np.full(n, 1.); np.minimum.at(wq, vv, q0)
        a_, b_, c_ = P[G[:, 0]], P[G[:, 1]], P[G[:, 2]]; e0, e1, e2 = b_ - a_, c_ - a_, P[vv] - a_; d00, d01, d11, d20, d21 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1), (e2 * e0).sum(1), (e2 * e1).sum(1); den = d00 * d11 - d01 ** 2 + 1e-18; bv, bw = (d11 * d20 - d01 * d21) / den, (d00 * d21 - d01 * d20) / den; inside = (bv > -.02) & (bw > -.02) & (bv + bw < 1.02); nn = N[G[:, 0]] * (1 - bv - bw)[:, None] + N[G[:, 1]] * bv[:, None] + N[G[:, 2]] * bw[:, None]; nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12; hq = np.abs((e2 * np.cross(e0, e1)).sum(1)) / np.sqrt(den)
        turned = ~gone & inside & (((nn * N[vv]).sum(1) < cosB) | (hq > dev)) # the light at the old corner must stay the same
        bad = turned | ~gone & ((d1 < np.where(lv[vv], np.minimum(cosA, worst[vv] - 2e-3), np.where(l1 < .014, np.minimum(cosA, worst[vv] - 1e-4), cosA))) | (d1 < .2) | (q1 < np.minimum(.12, wq[vv])) | (l1 > longest)); badv = np.zeros(n, bool); badv[vv[bad]] = True
        ng = np.bincount(vv[gone], minlength=n); badv |= (ng != np.where(bd, 1, 2)) & (tgt >= 0); badv |= bd & (tgt >= 0) & ~bd[np.maximum(tgt, 0)]; good = (tgt >= 0) & ~badv
        # link condition: v and w may share only the corners of the faces that vanish
        nbr = np.concatenate([Eu, Eu[:, ::-1]]); gk = good[nbr[:, 0]]; m = nbr[gk]; code = m[:, 1] * n + tgt[m[:, 0]]; have = np.sort(np.concatenate([Eu[:, 0] * n + Eu[:, 1], Eu[:, 1] * n + Eu[:, 0]])); idx = np.minimum(np.searchsorted(have, code), len(have) - 1); sh = have[idx] == code; common = np.bincount(m[sh, 0], minlength=n); good &= common == np.where(bd, 1, 2)
        if good.sum() < max(3, n * .0004) and it > 6: break
        # independent set: a collapse wins only if it is the cheapest in its whole neighbourhood
        cst[~good] = np.inf; reach = cst.copy(); np.minimum.at(reach, Eu[:, 0], cst[Eu[:, 1]]); np.minimum.at(reach, Eu[:, 1], cst[Eu[:, 0]]); r2 = reach.copy(); np.minimum.at(r2, Eu[:, 0], reach[Eu[:, 1]]); np.minimum.at(r2, Eu[:, 1], reach[Eu[:, 0]]); win = good & (cst <= r2)
        if not win.any(): continue
        wv = np.flatnonzero(win); q = wv[bd[wv] | lv[wv]]; drift[tgt[q]] = np.maximum(drift[tgt[q]], drift[q] + .0001); to = np.arange(n); to[wv] = tgt[wv]; F = to[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return fix(Soup(P[F], N[F], U[F]))

def soften(s, deg=40):
    """One normal where faces meet at a small angle, so that strips are smooth and share their points."""
    P, N = s.P.reshape(-1, 3), s.N.reshape(-1, 3); _, inv = np.unique(np.round(P / 1e-5).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel(); m = np.zeros((inv.max() + 1, 3)); np.add.at(m, inv, N); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12; m = m[inv]; k = (m * N).sum(1) > math.cos(math.radians(deg)); return Soup(s.P, np.where(k[:, None], m, N).reshape(-1, 3, 3), s.U)

def reduce(s, target):
    """Far fewer triangles for a dense smooth skin (Blender's quadric decimation). Every corner that stays is put back onto the dense
    skin and takes its place, normal and uv from there; open edges stay on the open edges."""
    import bpy
    from scipy.spatial import cKDTree
    _, first, inv = np.unique(np.round(s.P.reshape(-1, 3) / 2e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); P, N, U = s.P.reshape(-1, 3)[first], s.N.reshape(-1, 3)[first], s.U.reshape(-1, 2)[first]; F = inv.reshape(-1, 3); whole = lambda F: F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; F = whole(F)
    if target >= len(F): return s
    def rim(F, n): E, c = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0, return_counts=True); b = np.zeros(n, bool); b[E[c == 1].ravel()] = True; return b
    me = bpy.data.meshes.new('thin'); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new('thin', me); bpy.context.scene.collection.objects.link(o); m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = target / len(F); m.use_collapse_triangulate = True
    q = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data; Q = np.empty(len(q.vertices) * 3, 'f'); q.vertices.foreach_get('co', Q); Q = Q.reshape(-1, 3); T = np.empty(len(q.polygons) * 3, 'i'); q.polygons.foreach_get('vertices', T); T = T.reshape(-1, 3); bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    on, to = rim(T, len(Q)), rim(F, len(P)); ix = cKDTree(P).query(Q)[1]
    if on.any(): k = np.flatnonzero(to); ix[on] = k[cKDTree(P[k]).query(Q[on])[1]]
    T = whole(ix[T]); T = T[np.unique(np.sort(T, 1), axis=0, return_index=True)[1]]; return fix(Soup(P[T], N[T], U[T]))

def lighter(s, uv=None, angle=3.5, dev=.0003, light=1.3, **k):
    """Large panels with fewer triangles and the same look. uv: the function that lays the panel out on the livery; its seams stay."""
    if uv is None: return simplify(s, angle, dev, light=light, **k)
    return simplify(Soup(s.P, s.N, uv(s.P.reshape(-1, 3), s.N.reshape(-1, 3), s.U.reshape(-1, 2)).reshape(-1, 3, 2)), angle, dev, light=light, seams=True, **k)

def plain(s): """The same for dark parts without a picture on them."""; return simplify(Soup(s.P, s.N, s.U * 0), 6, .0005, light=3)
