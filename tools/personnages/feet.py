import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from cycle import *
D = sys.argv[1]
for f in sys.argv[2:]:
    b,t,P,Rt,leg = load(f'{D}/{f}.bvh'); T,e = period(t,P); p,r,v = fit(t,P,Rt,T); L=.85; N=128
    for s in ('Left','Right'):
        an, tb, te = p[s+'Foot']*L*100, p[s+'ToeBase']*L*100, p[s+'ToeBase_end']*L*100; fw = r[s+'Foot'][:,:,2]; pit = np.degrees(np.arctan2(fw[:,1], np.hypot(fw[:,0],fw[:,2]))); yaw = np.degrees(np.arctan2(fw[:,0],fw[:,2])); tw = r[s+'ToeBase'][:,:,2]; tp = np.degrees(np.arcsin(np.clip(tw[:,1],-1,1)))
        # vitesse au sol du pied : vitesse sur place + v ; proche de 0 = appui
        dt = T/N; va = np.gradient(np.r_[an[-1:],an,an[:1]], axis=0)[1:-1]/dt/100; vt = np.gradient(np.r_[tb[-1:],tb,tb[:1]], axis=0)[1:-1]/dt/100
        ga = np.hypot(va[:,2]+v*L, va[:,1]); gt = np.hypot(vt[:,2]+v*L, vt[:,1]); st = (gt < .22*v*L) & (tb[:,1] < tb[:,1].min()+3.5); i0 = next(i for i in range(N) if st[i] and not st[i-1]); n = 0
        while st[(i0+n)%N] and n < N: n += 1
        ii = (i0 - 6 + np.arange(0, n+14, max(1,(n+14)//13)))%N
        print(f"{f} {s} v={v*L*3.6:.1f} appui {n/N:.2f} (total {st.sum()/N:.2f}) début {i0/N:.2f} | cheville min {an[:,1].min():.1f} orteil min {tb[:,1].min():.1f} bout min {te[:,1].min():.1f}  lacet {yaw[st].mean():.0f}°")
        print('   tangage', ' '.join(f'{x:4.0f}' for x in pit[ii])); print('   chev y ', ' '.join(f'{x:4.1f}' for x in an[ii,1])); print('   orteil ', ' '.join(f'{x:4.1f}' for x in tb[ii,1])); print('   vit chv', ' '.join(f'{x:4.1f}' for x in ga[ii])); print('   vit ort', ' '.join(f'{x:4.1f}' for x in gt[ii]))
