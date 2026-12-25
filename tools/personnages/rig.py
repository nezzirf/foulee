"""Squelette de l'appli tiré du squelette MakeHuman : 27 os, rotations de repos nulles."""
import numpy as np
SOLE = .026  # épaisseur de semelle : tout le corps est rehaussé d'autant
BASE = ['hips','spine1','spine2','chest','neck','head','tail']; SIDE = ['clav','arm1','arm2','fore1','fore2','hand','thigh','shin','foot','toe']
NAMES = BASE + [n+e for e in 'LR' for n in SIDE]; IX = {n:i for i,n in enumerate(NAMES)}
PAR = {'hips':None,'spine1':'hips','spine2':'spine1','chest':'spine2','neck':'chest','head':'neck','tail':'head'}
for e in 'LR': PAR.update({'clav'+e:'chest','arm1'+e:'clav'+e,'arm2'+e:'arm1'+e,'fore1'+e:'arm2'+e,'fore2'+e:'fore1'+e,'hand'+e:'fore2'+e,'thigh'+e:'hips','shin'+e:'thigh'+e,'foot'+e:'shin'+e,'toe'+e:'foot'+e})
def group(b):
    e = b[-1] if b[-2:] in ('.L','.R') else ''; n = b[:-2] if e else b
    if n in ('root','pelvis'): r = 'hips'
    elif n in ('spine05','spine04'): r = 'spine1'
    elif n in ('spine03','spine02'): r = 'spine2'
    elif n in ('spine01','breast'): r = 'chest'
    elif n in ('neck01','neck02'): r = 'neck'
    elif n in ('clavicle','shoulder01'): r = 'clav'+e
    elif n in ('upperarm01','upperarm02'): r = 'arm'+n[-1]+e
    elif n in ('lowerarm01','lowerarm02'): r = 'fore'+n[-1]+e
    elif n == 'wrist' or n.startswith('finger') or n.startswith('metacarpal'): r = 'hand'+e
    elif n in ('upperleg01','upperleg02'): r = 'thigh'+e
    elif n in ('lowerleg01','lowerleg02'): r = 'shin'+e
    elif n == 'foot': r = 'foot'+e
    elif n.startswith('toe'): r = 'toe'+e
    else: r = 'head'
    return IX[r]
def joints(H):
    b = H.bones; h = lambda n: b[n][0]; up = np.array([0,SOLE,0]); J = {'hips': (h('upperleg01.L')+h('upperleg01.R'))/2+[0,.03,0], 'spine1': h('spine05'), 'spine2': h('spine03'), 'chest': h('spine01'), 'neck': h('neck01'), 'head': h('neck03'), 'tail': h('head')+[0,.1,-.09]}
    for e in 'LR':
        s = '.'+e; J.update({'clav'+e: h('clavicle'+s), 'arm1'+e: h('upperarm01'+s), 'arm2'+e: h('upperarm02'+s), 'fore1'+e: h('lowerarm01'+s), 'fore2'+e: h('lowerarm02'+s), 'hand'+e: h('wrist'+s), 'thigh'+e: h('upperleg01'+s), 'shin'+e: h('lowerleg01'+s), 'foot'+e: h('foot'+s), 'toe'+e: h('toe2-1'+s)*.5+h('toe1-1'+s)*.5})
    return np.array([J[n] for n in NAMES]) + up
