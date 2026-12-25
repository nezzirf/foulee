# Foulée

Application de course virtuelle pour tapis Fitness Doctor X-Trail 500.

**Lancer** : double-clic sur `Lancer Foulee.cmd` (Node.js et Chrome ou Edge requis). Garde la fenêtre noire ouverte pendant la course.

**Connecter le tapis** : Bluetooth activé dans Windows, Kinomap fermé sur le téléphone, puis « Appareils » → « Connecter ».

**Clavier** : `C` change de vue, `Échap` met en pause, `↑` `↓` règlent la vitesse en mode démo.

**Tests** : `npm test`

**Personnages** : corps, visages, peaux et cheveux de MakeHuman (CC0). Foulée tirée de captures de vraies personnes : *The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.* La foulée a été comparée aux mesures de coureurs sur tapis de Fukuchi et al. (doi 10.6084/m9.figshare.4543435), qui ne sont pas incluses.

**Décor** : ciels, sols, écorces, feuillages et herbes photographiés, de Poly Haven (CC0). Affichage dans `public/js/nature.js`. Les scripts qui préparent ces fichiers sont dans `tools`, avec leur mode d'emploi.

Protocoles gérés : FTMS et FitShow (d'après le projet libre qdomyos-zwift). Rendu : three.js (licence MIT). Police : Rubik (licence OFL).

**Parc de la Tête d'Or** : reconstitué à l'échelle 1 avec les données © contributeurs OpenStreetMap (licence ODbL) et IGN LiDAR HD, BD ORTHO, RGE ALTI (Licence Ouverte 2.0). `public/data/parc.gz` est produit par les scripts de `tools/parc` à partir de ces sources (non incluses).

## Entraînement avec une vidéo
Dans **Entraînement**, choisis ta séance, puis **Avec une vidéo**. Une fenêtre flottante affiche le bloc en cours, le temps restant et la vitesse à tenir par-dessus Netflix, Prime Video, HBO Max, etc. La vitesse et la pente automatiques sont coupées dans ce mode.
Code : `public/js/stream.js` (fenêtre) et `public/js/clock.js` (minuteur qui continue en arrière-plan).
