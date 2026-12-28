# Refabriquer les images et les modèles

Rien ici ne sert à lancer Foulée. Ces scripts reconstruisent `public/data/*.gz` et `public/img/` à partir de sources libres, trop lourdes pour être incluses (environ 1 Go). Ils utilisent Blender 5.2 et le Python fourni avec lui (numpy, OpenImageIO).

| Dossier | Résultat | Sources |
|---|---|---|
| `parc` | `data/parc.gz`, `js/parc-routes.js` | OpenStreetMap, IGN |
| `personnages` | `data/runner.gz`, `img/coureur/` | MakeHuman (CC0), captures de Carnegie Mellon |
| `decor` | `data/arbres.gz`, `img/decor/` | Poly Haven (CC0) |
| `vignettes` | `img/*.jpg` | l'appli elle-même |

## Parc de la Tête d'Or
1. `fetch.mjs`, `far.mjs`, `trees.mjs` puis `build.mjs <public>` : carte, relief, arbres et bâtiments dans `parc.gz`.
2. `grand.mjs` : garde les vraies allées, puis cherche la boucle unique la plus courte qui passe partout.
3. `trace.mjs <public>` : lisse les tracés, règle les altitudes et écrit `parc-routes.js`.

## Personnages
1. `peau_visage.py`, puis `skins.py`, puis `hairtex.py` : visages en haute définition, peaux du corps, mèches de cheveux et tissu. `visage.py` contient les réglages communs (naissance des cheveux, cadrage, paupières).
2. `gait.py`, `clips.py` : captures de vraies personnes transformées en cycles de foulée, pied posé sans glisser. `doigts.json` donne la flexion de chaque doigt au repos, en marche et en course.
3. `simuler.sh` : vêtements simulés sur ces cycles.
4. `assembler.sh` : modèles détaillés et légers, rangés dans `runner.gz`. `coiffe.py` y pose les cheveux mèche par mèche. Si la pose des bras au repos change, refaire d'abord les vêtements « debout » de l'étape 3.

## Décor
1. `sol.py` : sols, roches, écorces et murs. `ciel.py` : les quatre ciels.
2. `cartes.py` photographie feuilles, palmes et herbes de vrais modèles, `feuillage.py` et `herbes.py` en font des planches.
3. `arbres.py` construit les 30 modèles d'arbres de `arbres.gz`.

Chaque script indique ses arguments dans ses premières lignes.

## Vignettes
`node vignettes.mjs <public> <sortie> "nom|parcours|distance|côté,recul,hauteur|vers"` puis `reduit.py`. Vues utilisées :
lac 250 m, col 1500, neige 900, plaine 5200, parc_tout 22400.
