from mh import Human
def man(root):
    H = Human(root); H.macro('male', .6, .28, .55, .75)
    for n,k in [('stomach/stomach-tone-incr',.3),('measure/measure-shoulder-dist-decr',.62),('torso/torso-vshape-decr',.15),('neck/neck-scale-horiz-decr',.1),('head/head-oval',.3),('head/head-fat-decr',.1),('mouth/mouth-angles-up',.25),('chin/chin-jaw-drop-decr',.1),('forehead/forehead-scale-vert-decr',.1)]: H.target(n,k)
    for n,k in [('armslegs/*lowerleg-muscle-incr',.35),('armslegs/*upperarm-shoulder-muscle-decr',.35),('eyes/*eye-scale-incr',.08)]: H.both(n,k)
    return H.finish(1.79)
def woman(root):
    H = Human(root); H.macro('female', .57, .31, .5, .9, .36, .85)
    for n,k in [('stomach/stomach-tone-incr',.3),('head/head-oval',.35),('mouth/mouth-angles-up',.3),('neck/neck-scale-vert-incr',.1),('buttocks/buttocks-volume-decr',.1),('measure/measure-shoulder-dist-decr',.2)]: H.target(n,k)
    for n,k in [('armslegs/*lowerleg-muscle-incr',.2)]: H.both(n,k)
    return H.finish(1.68)
