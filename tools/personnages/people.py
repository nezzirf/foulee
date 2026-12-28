from mh import Human; from visage import Mimiques
# traits et expression au repos : regard ouvert, léger sourire
TRAITS = {'m': [('chin/chin-prominent-incr',.18),('chin/chin-bones-incr',.35),('chin/chin-width-incr',.12),('cheek/*cheek-bones-incr',.45),('cheek/*cheek-volume-decr',.30),('nose/nose-scale-horiz-decr',.30),('nose/nose-width3-decr',.35),('nose/nose-point-width-decr',.30),('nose/nose-volume-decr',.2),('eyes/*eye-scale-incr',.10),('eyes/*eye-bag-decr',.5),('eyebrows/eyebrows-trans-down',.10),('mouth/mouth-scale-horiz-incr',.12),('mouth/mouth-upperlip-volume-incr',.12),('head/head-fat-decr',.25),('ears/*ear-wing-decr',.25)],
          'f': [('chin/chin-width-decr',.25),('chin/chin-height-decr',.15),('cheek/*cheek-bones-incr',.40),('cheek/*cheek-volume-incr',.05),('nose/nose-scale-horiz-decr',.35),('nose/nose-width3-decr',.35),('nose/nose-point-width-decr',.35),('nose/nose-scale-depth-decr',.15),('nose/nose-point-up',.2),('eyes/*eye-scale-incr',.16),('eyes/*eye-bag-decr',.6),('eyes/*eye-corner2-up',.15),('mouth/mouth-upperlip-volume-incr',.25),('mouth/mouth-lowerlip-volume-incr',.15),('mouth/mouth-cupidsbow-incr',.2),('ears/*ear-wing-decr',.3)]}
REPOS = {'m': {'MouthLeftPullUp':.30,'MouthRightPullUp':.26,'LeftCheekUp':.20,'RightCheekUp':.18,'LeftOuterBrowUp':.06,'RightOuterBrowUp':.06,'LeftLowerLidUp':.12,'RightLowerLidUp':.12},
         'f': {'MouthLeftPullUp':.34,'MouthRightPullUp':.30,'LeftCheekUp':.20,'RightCheekUp':.18,'LeftOuterBrowUp':.18,'RightOuterBrowUp':.18,'LeftLowerLidUp':.20,'RightLowerLidUp':.20,'LeftUpperLidClosed':.12,'RightUpperLidClosed':.12}}
# formes mélangées en direct par l'appli
FORMES = {'souffle': {'JawDrop':.34,'lowerLipDown':.15,'UpperLipUp':.12}, 'sourire': {'MouthLeftPullUp':.55,'MouthRightPullUp':.55,'LeftCheekUp':.55,'RightCheekUp':.55,'LeftLowerLidUp':.35,'RightLowerLidUp':.35,'MouthLeftPullSide':.2,'MouthRightPullSide':.2}, 'effort': {'LeftBrowDown':.45,'RightBrowDown':.45,'LeftLowerLidUp':.35,'RightLowerLidUp':.35,'NoseWrinkler':.12}}
def expression(H, k):
    H.mim = Mimiques(H.root); H.neutre = H.v; H.k_ = k; H.v = H.mim.poser(H,REPOS[k]); H.formes = {}; keep = H.v
    for n,m in FORMES.items(): t = dict(REPOS[k]); [t.__setitem__(a,t.get(a,0)+x) for a,x in m.items()]; H.v = H.neutre; H.formes[n] = H.mim.poser(H,t)-keep
    H.v = keep; return H
def man(root):
    H = Human(root); H.macro('male', .6, .28, .55, .75)
    for n,k in [('stomach/stomach-tone-incr',.3),('measure/measure-shoulder-dist-decr',.62),('torso/torso-vshape-decr',.15),('neck/neck-scale-horiz-decr',.1),('head/head-oval',.3),('head/head-fat-decr',.1),('mouth/mouth-angles-up',.25),('chin/chin-jaw-drop-decr',.1),('forehead/forehead-scale-vert-decr',.1)]: H.target(n,k)
    for n,k in [('armslegs/*lowerleg-muscle-incr',.35),('armslegs/*upperarm-shoulder-muscle-decr',.35),('eyes/*eye-scale-incr',.08)]: H.both(n,k)
    return expression(H.finish(1.79,TRAITS['m']),'m')
def woman(root):
    H = Human(root); H.macro('female', .57, .31, .5, .9, .36, .85)
    for n,k in [('stomach/stomach-tone-incr',.3),('head/head-oval',.35),('mouth/mouth-angles-up',.3),('neck/neck-scale-vert-incr',.1),('buttocks/buttocks-volume-decr',.1),('measure/measure-shoulder-dist-decr',.2)]: H.target(n,k)
    for n,k in [('armslegs/*lowerleg-muscle-incr',.2)]: H.both(n,k)
    return expression(H.finish(1.68,TRAITS['f']),'f')
