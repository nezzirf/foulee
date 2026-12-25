import numpy as np, re
def euler(axis, a):
    c, s = np.cos(a), np.sin(a); o, z = np.ones_like(a), np.zeros_like(a)
    m = {'X': [[o,z,z],[z,c,-s],[z,s,c]], 'Y': [[c,z,s],[z,o,z],[-s,z,c]], 'Z': [[c,-s,z],[s,c,z],[z,z,o]]}[axis]
    return np.moveaxis(np.array(m), (0,1), (-2,-1))
class BVH:
    def __init__(s, path):
        t = open(path).read().split('MOTION'); s.names, s.parent, s.off, s.ch, st = [], [], [], [], []; cur = -1; end = False
        for l in t[0].splitlines():
            w = l.split()
            if not w: continue
            if w[0] in ('ROOT','JOINT'): s.names.append(w[1]); s.parent.append(cur); s.off.append(None); s.ch.append([]); new = len(s.names)-1
            elif w[0] == 'End': s.names.append(s.names[cur]+'_end'); s.parent.append(cur); s.off.append(None); s.ch.append([]); new = len(s.names)-1
            elif w[0] == '{': st.append(cur); cur = new
            elif w[0] == '}': cur = st.pop()
            elif w[0] == 'OFFSET': s.off[cur] = [float(x) for x in w[1:4]]
            elif w[0] == 'CHANNELS': s.ch[cur] = w[2:]
        m = t[1].strip().splitlines(); s.n = int(m[0].split()[1]); s.dt = float(m[1].split()[2]); s.data = np.array([[float(x) for x in r.split()] for r in m[2:2+s.n]]); s.n = len(s.data)
        s.off = np.array(s.off); s.R, s.P = [None]*len(s.names), [None]*len(s.names); k = 0
        for j in range(len(s.names)):
            L = np.tile(np.eye(3), (s.n,1,1)); T = np.tile(s.off[j], (s.n,1))
            for c in s.ch[j]:
                v = s.data[:,k]; k += 1
                if c.endswith('position'): T = T.copy(); T[:, 'XYZ'.index(c[0])] = v if s.parent[j] < 0 else T[:, 'XYZ'.index(c[0])]*0+v
                else: L = L @ euler(c[0], np.radians(v))
            p = s.parent[j]
            if p < 0: s.R[j], s.P[j] = L, T
            else: s.R[j] = s.R[p] @ L; s.P[j] = s.P[p] + np.einsum('nij,j->ni', s.R[p], s.off[j])
        s.ix = {n:i for i,n in enumerate(s.names)}
    def p(s, n): return s.P[s.ix[n]]
    def r(s, n): return s.R[s.ix[n]]
