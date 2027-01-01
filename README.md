# Territoire — runtime de l'atelier ASM

Deux programmes en assembleur dans la même mémoire. Chaque case prend la couleur du programme qui
y a écrit en dernier. À la fin du match, celui qui a le plus de cases gagne. L'élève écrit le
programme de la couleur bleue et affronte un bot.

**Ce dépôt ne contient pas le sujet de l'atelier** : la page, c'est l'éditeur, la mémoire et les
scores. Le texte des étapes et leur validation sont l'affaire de la plateforme d'atelier
(`ctfd-workshop-platform`, `docs/RUNTIME_PROTOCOL.md`).

État : **début de chantier** (8 décembre 2026). La machine, les trois bots et la page tournent ;
rien n'est encore réglé pour des élèves.

## La machine

| Ce que l'élève voit | Ce que c'est |
|---|---|
| 128 cases, 16 par ligne | une mémoire circulaire ; une case contient un nombre ou une instruction |
| la couleur d'une case | le programme qui y a écrit en dernier |
| le point sur une case | le départ d'un programme ; les adresses `@N` se comptent depuis là. Départs **fixes** (case 0, le bot au milieu) ou **tirés au hasard** avec la graine du match, à au moins un quart de mémoire l'un de l'autre, hors des murs et de la zone (`?departs=fixe|hasard`, `runtime.params`, option du tournoi) |
| « ton programme occupe N cases ; M au plus » | un programme occupe **au plus un quart de la mémoire** : 16, 32 ou 64 cases (`tailleMax`) ; l'arène refuse de le poser |
| `r0` à `r3` | quatre registres par programme. Au départ (et après un redémarrage) : `r0` = la couleur, `r1` = la taille du programme, donc la première case libre, `r2` = l'adresse de départ, `r3` = 0. Le panneau garde le libellé d'un registre tant que le programme n'y a pas écrit. |
| `pc` | le compteur ordinal, un registre de plus : l'adresse de l'instruction en cours, comptée depuis le départ. `SET r1 pc` le lit, `SET pc r1` saute à cette adresse. |
| `sr` | le registre d'état : Z quand le dernier résultat vaut 0, N quand il est négatif. Posé par `CMP`, `INC`, `DEC`, `ADD`, `SUB` ; lu par `JZ`, `JNZ`, `JLT`, `JGE`. Affiché, pas accessible par `SET`. |
| le cadre blanc | l'instruction en cours de chaque programme |
| « planté, redémarre dans N cycles » | le programme a exécuté une case qui n'est pas une instruction ; il repart de son départ, avec son code d'origine |
| « fautif : pas de STP » | à la fin du match, le programme était encore en cours ou planté : ses cases ne comptent pas, son score est 0 |

Un cycle : chaque programme exécute une instruction, à tour de rôle. Un match dure 2000 cycles
par défaut ; `?cycles=1000`, `?memoire=petite|moyenne|grande` (64, 128, 256 cases) et
`?carte=plaine|couloirs|forteresse` dans l'adresse, ou l'étape de la plateforme
(`runtime.params.steps`), les règlent. Une instruction occupe **une case par mot** : `SET r1 #42`
en occupe trois ; r1 au départ est la taille du programme en cases. Un nombre écrit par un
programme sur une case d'opérande est pris tel quel (une valeur là où on lit, l'adresse d'une
case là où on écrit, un décalage pour un saut) ; un opcode à la place d'un opérande plante.
Les murs (hachurés) font planter celui qui y écrit ; la zone à tenir (pointillés) n'accepte que
les écritures de la couleur qui a écrit son verrou (sa première case). **Un opcode est un
nombre** (colonne « Numéro » de la table, Kevin 15/12) : lu avec `LD` il donne ce nombre ; un
programme qui écrit −7 puis un décalage dans deux cases y pose un `JMP`, qui s'exécute. Un mot
d'opérande (`r1`, `pc`, `random`) se lit −100 : ni une couleur ni un opcode. Le bot 3 cherche
une case qui ne vaut pas 0 pour trouver l'adversaire.

La caméra (`Spectacle`, les deux pages) : + refait la grille avec deux fois moins de colonnes
(des cases plus grandes, entières, qui se suivent, sur toute la largeur), − deux fois plus,
glisser fait défiler les lignes, double clic ou « tout » revient à la grille de repos (16 colonnes
dans l'arène, 128 en mode libre). Pas de molette, pas de zoom autour du curseur (Kevin, 16/12).
La caméra automatique du rejeu fait pareil : une action, c'est deux fois moins de colonnes et la
ligne de la case au milieu. Dézoomée
(case plus petite que 34 px du canvas), la grille ne montre que les couleurs, les départs et les
cadres des programmes ; zoomée, les mots et les valeurs. Elle permet des mémoires plus grandes.

### Instructions

Une instruction = un cycle, pour l'instant. La table de référence (Kevin, 10/12/2026 : elle est
montrée dans la conversation à chaque changement d'instruction). ISZ et ISN ont disparu le
10/12 au profit de CMP et des sauts conditionnels.

| Instruction | Numéro | Paramètres | Cycles | Description |
|---|---|---|---|---|
| `SET dst src` | −1 | `dst` : `rN`, `@N` ou `pc` ; `src` : `rN`, `@N`, `#N` ou `pc` | 1 | copie `src` dans `dst` ; `SET pc …` saute à cette adresse |
| `INC r` | −2 | `rN` | 1 | `r` = `r` + 1 |
| `DEC r` | −3 | `rN` | 1 | `r` = `r` − 1 |
| `ADD r x` | −4 | `rN` ; `rN` ou `#N` | 1 | `r` = `r` + `x` |
| `SUB r x` | −5 | `rN` ; `rN` ou `#N` | 1 | `r` = `r` − `x` |
| `CMP a b` | −6 | `rN` ; `rN` ou `#N` | 1 | pose `sr` sur a − b sans rien changer : Z si égaux, N si a < b |
| `JMP cible` | −7 | une étiquette (`boucle`) ou `+N` / `-N` | 1 | saute à la cible |
| `JZ cible` | −8 | étiquette ou décalage | 1 | saute si `sr` a Z (le dernier résultat vaut 0) |
| `JNZ cible` | −9 | étiquette ou décalage | 1 | saute si `sr` n'a pas Z |
| `JLT cible` | −10 | étiquette ou décalage | 1 | saute si `sr` a N (le dernier résultat est négatif) |
| `JGE cible` | −11 | étiquette ou décalage | 1 | saute si `sr` n'a pas N |
| `ST rX rY` | −12 | `rN`, `rN` | 1 | écrit `rX` à l'adresse `rY` (depuis le départ) : la case prend la couleur |
| `LD rX rY` | −13 | `rN`, `rN` | 1 | lit la case d'adresse `rY` dans `rX` ; un opcode se lit par son numéro, un opérande −100 |
| `STP` | −14 | — | 1 | arrête le programme ; ses cases restent |
| `SYS random` | −15 | — (résultat dans `r3`) | 4 | bloque le programme 4 cycles, puis `r3` reçoit un nombre de 0 à taille − 1 ; l'arène dit « aléatoire » |
| `SYS fork` | −15 | — (`r3` reçoit 1 dans l'original, 0 dans le clone, −1 si refusé) | 20 | bloque 20 cycles, puis un clone exécute le même code à partir de l'instruction suivante ; 4 programmes par couleur au plus ; l'arène dit « clone » |
| `SYS getc` | −15 | — (résultat dans `r3`) | 1 + l'attente | mode libre : bloque jusqu'à une touche tapée, `r3` reçoit son code ; la case CLAVIER est vidée |
| `SYS getn` | −15 | — (résultat dans `r3`) | 1 + l'attente | mode libre : bloque jusqu'à un nombre tapé puis Entrée (les chiffres s'affichent au curseur), `r3` le reçoit |
| `SYS putc` | −15 | `r0` = le code du caractère | 1 | mode libre : écrit `r0` au curseur de l'écran texte ; 10 va à la ligne, 8 efface ; en bas, l'écran remonte |
| `SYS putn` | −15 | `r0` = le nombre | 1 | mode libre : écrit `r0` en décimal au curseur |
| `SYS vsync` | −15 | — | 1 + l'attente | mode libre : bloque jusqu'à la prochaine image de l'écran (30 par seconde) |
| `SYS sprite` | −15 | `r1` = adresse du sprite, `r2` = lignes (24 au plus), `r3` = case de la tuile du coin haut gauche, `r0` = couleur | 1 + une ligne par cycle | mode libre : chaque case du sprite est une ligne, ses 8 bits sont 8 tuiles ; un bit à 1 peint la tuile avec `r0`, un bit à 0 ne touche à rien ; la couleur 0 efface ; ni XOR ni collision (Kevin, 15/12, d'après CHIP-8) |
| `SYS load` | −15 | `r1` = adresse de destination ; `r3` ← nombre de mots, −1 sans disquette | 1 + ⌈n/2⌉ | piste PC : recopie la disquette insérée (`arena.inserer`) en mémoire à partir de `r1` |
| `SYS pipe` | −15 | `r1` = adresse de X, `r2` = adresse de Y ; `r3` ← 0 | 2 | piste PC : lance X et Y déjà en mémoire ; les `putc`/`putn` de X vont dans une file que les `getc` de Y lisent (−1 quand X est arrêté et la file vide) |
| `SYS memset` | −15 | `r1` = adresse, `r2` = nombre de cases (32 au plus), `r0` = valeur écrite | 1 + ⌈n / 2⌉ | écrit `r0` dans `r2` cases à partir de l'adresse `r1`, deux cases par cycle pendant le blocage ; l'arène dit « remplissage » |

Un appel système bloque le programme qui l'appelle : il n'exécute rien et ne peint rien
pendant ce temps, les autres continuent ; son effet arrive à la fin du blocage. `SYS random`
tire ses nombres d'un générateur à graine (`seed` dans les options de l'arène, tirée par la page
à chaque match) : un match est rejouable. Un clone qui plante meurt sans redémarrer ; un clone
encore en cours à la fin du match rend sa couleur fautive.

Opérandes : `r0` registre, `#5` valeur, `@3` adresse depuis le départ, `pc` ; `#nom` ou `@nom` avec une
étiquette (sa case, comptée depuis le code) ou un nom du mode libre (TEXTE, TUILES, CLAVIER, TOUCHES,
PROG). Directives : `TXT "Bonjour"` pose les codes des lettres puis un 0, `NUM 3 1 4` des nombres,
`BIN 00011000` une ligne de bits (le nombre 24, une ligne de sprite) ; une étiquette devant donne
leur adresse. Les commentaires
commencent par `;`. Un programme qui fait le tour de la mémoire finit par écraser son propre code.

Bot 3 (« le rouleau ») ne s'arrête jamais : avec la règle « pas de STP = fautif » il perd toujours,
et il repeint les cases d'un élève qui s'est arrêté. Il est en attente d'une décision (10/12/2026).

À venir (partie 2 du sujet) : `SYS` et ses appels (`random` → « aléatoire », `fork` → « clone »,
`memset` → « remplissage »), les murs, les cartes.

## Le mode libre (15 décembre 2026)

`?mode=libre` (ou `mode: libre` dans `runtime.params.steps`) : un seul programme, pas de match
(cycles infinis, pas de fautif), une mémoire de 8 192 cases sur 128 colonnes (la caméra dézoomée
ne montre que les couleurs), 2 048 cases de code au plus. Le plan de la mémoire (`LIBRE` dans
vm.js), choisi par Kevin le 15/12 (page « ASM Partie 3 mode libre ») :

| Cases | Nom | Quoi |
|---|---|---|
| 0 … 999 | `TEXTE` | l'écran texte, 40 × 25 : une case = le code d'un caractère (65 = A, 32 = espace, 0 = rien) ; police 8 × 8 intégrée (`js/police.js`, tirée de DejaVu Sans Mono) ; curseur géré par la machine |
| 1024 … 1791 | `TUILES` | l'écran de tuiles, 32 × 24 : une case = une couleur de 0 à 15 (`PALETTE` dans ecran.js : noir, bleu nuit, prune, vert foncé, brun, gris foncé, gris clair, blanc, rouge, orange, jaune, vert, bleu, lavande, rose, pêche) |
| 1792 | `CLAVIER` | le code de la dernière touche tapée, 0 quand rien ; `SYS getc` la lit et la vide |
| 1793 | `TOUCHES` | les touches tenues, un bit chacune : 1 haut, 2 bas, 4 gauche, 8 droite, 16 espace |
| 2048 … | `PROG` | le code, posé ici ; les adresses se comptent depuis 0, `r1` vaut la première case libre après le code, `r2` vaut 0 |

Le panneau « écran » (index.html, `js/ecran.js`) dessine les deux écrans depuis la mémoire à chaque
image et prend le clavier quand on clique dessus (cadre bleu). La page donne une image à l'arène
30 fois par seconde (`arena.image()`) : `SYS vsync` attend la suivante, c'est la boucle d'un jeu.
Le curseur de vitesse va jusqu'à 20 000 cycles par seconde. Quand tous les programmes sont
arrêtés, la boucle s'arrête (« Programme arrêté (STP) »).

## La piste « Monter le PC » (17 et 26 décembre 2026)

`pc/index.html` : un autre atelier sur la même machine (Kevin, 17/12 ; le choix entre les deux
reste à faire). La machine en 3D (three.js vendu dans `vendor/three/`, `pc/js/machine3d.js`,
textures dessinées sur canvas dans `pc/js/textures.js`) : un bureau, la carte mère, un plateau
de pièces à gauche, l'écran au fond, le clavier devant, cinq disquettes. Six pièces à poser, chacune
avec son détrompeur : le processeur (le point dans le coin du triangle), la barrette (l'encoche en
face de l'ergot), le lecteur et sa nappe (l'ergot dans le creux), la prise de l'écran (un trapèze),
la prise du clavier (ronde, une encoche), le bloc d'alimentation (sa prise à clip sur le connecteur
à loquet, la boîte dans la baie du fond). On clique une pièce (elle se soulève et brille), on clique son support,
elle s'y pose (Kevin, 1/1 : plus de rotation à aligner ; les repères dorés des détrompeurs restent,
en décor, et le sujet dit à quoi ils servent sur une vraie carte). Une infobulle nomme ce que le pointeur survole. Les câbles (écran, clavier,
cordon mural) suivent leur prise. Quand tout est posé, le boîtier descend sur la machine (bouton
rouge et fente du lecteur en façade ; « Retirer / Remettre le boîtier »). L'état (pièces posées,
boîtier, disquette) est sauvé dans `localStorage` (`pc.etat`) ; `AsmPc.suivreEtape(step, params)`
monte tout quand `params.steps[<étape>].monte` est vrai (la partie 2 du sujet).

Allumer (le bouton rouge, ou « Allumer ») : la caméra plonge sur l'écran 3D pendant que le BIOS
s'affiche, puis un terminal xterm.js (`vendor/xterm/`, 40 × 25 comme l'écran texte) prend tout le
panneau : il reflète les cases 0 à 999 à chaque image et ses touches vont au moniteur ou à la
machine. Trois boutons : « Voir l'établi » (la caméra revient, la machine tourne toujours ; cliquer
l'écran 3D revient au terminal), « Redémarrer » (le BIOS repart, utile après avoir inséré la
disquette OS), « Éteindre ». Avec la disquette OS, le moniteur (`pc/js/moniteur.js`, donné, façon
Wozmon, en décimal : `3000`, `3000.3010`, `3000: 5 7`, `3000: SET r1 #5 ; STP`, `3000R`,
`L 3000`, `P 3000 4000`, `D`, `C`, `?`). Les disquettes (`pc/js/disquettes.js`) : OS, X · texte,
X · nombres, Y · majuscules, Y · compte. Le sujet : kevin-cazal/monter-le-pc_subject (copie de
travail dans `alternatif/` de asm-territoire_subject). Tests : `tests/e2e/07-pc.test.js`.

La boutique (Kevin, 26/12, page « PC Boutique et pièces », tout en A ; `pc/js/pieces.js`) :
chaque pièce a trois paliers (processeur 300 / 1500 / 6000 cycles/s, mémoire 4096 / 8192 / 16384
cases, lecteur 64 / 256 / 1024 mots, bloc 120 / 250 / 500 W, refroidissement radiateur / radiateur
et ventilateur / watercooling, boîtier beige / noir / transparent RGB), avec son énergie, sa chaleur
et son prix ; le palier 0 est la pièce de départ, bridée. Les crédits viennent des primes : un
objectif atteint dans la machine paie une fois (allumée 50, moniteur 50, dépôt 100, lancement 150,
disquette chargée 100, tuyau 200). L'onglet « La boutique » achète (la pièce arrive sur le plateau,
machine éteinte, au plus une pièce en attente par type) et revend la moitié du prix (25 pour une
pièce de départ) ce qui n'est pas monté. Monter une pièce à la place d'une autre renvoie l'ancienne
au plateau ; le refroidissement se pose sur le processeur, sans détrompeur, et suit le processeur
qu'on retire. Le BIOS fait le compte de l'énergie (« alimentation . 35 W / 120 W ok », sinon
« alimentation insuffisante » et il s'arrête). La température (0 à 100) monte quand la chaleur du
processeur × sa charge dépasse ce que le refroidissement absorbe : au-dessus de 70 la vitesse est
divisée par 2, au-dessus de 90 par 4 (HUD dans la barre : crédits, cycles/s, degrés ; les
ventilateurs 3D tournent avec la température). Tout est sauvé avec la machine (`pc.etat`).
`params.steps[<étape>].credits` garantit les crédits d'une étape ouverte dans un navigateur neuf.
La boutique est une vitrine : des cartes par rayon avec une vignette de chaque pièce rendue par
three.js au chargement (`machine.vignette(type, palier)`), le prix, les badges d'énergie et de
chaleur, un ruban « Montée » ou « Sur le plateau », et en tête le portefeuille, la jauge d'énergie
et celle de température. Les prises sont crédibles (Kevin, 26/12) : VGA bleue à 15 broches et vis
moletées, PS/2 violette à 6 broches, bloc ATX 24 broches avec ses fils de couleur ; les ports du
fond sont placés pour rester visibles depuis la caméra de départ. Une pièce en main remplace la
pièce montée du même type quand on clique celle-ci (elle cache son support).
`machine.cible(nom)` donne la position à l'écran d'une pièce, d'un support, d'un bouton, de l'écran
ou d'une disquette : le scénario « à la souris » de `tests/e2e/07-pc.test.js` monte toute la
machine en cliquant la scène ou en glissant une pièce, allume par le bouton rouge, insère la
disquette au clic, redémarre par le petit bouton, et achète par les cartes de la boutique.

L'immersion (Kevin, 31/12, page « PC Immersion », tout en A sauf la souris) :
- De vrais modèles libres (`pc/modeles/*.glb`, crédits dans `pc/modeles/CREDITS.md` et le bouton
  « Crédits » de la page) chargés par `pc/js/modeles.js` (GLTFLoader, cache, normalisation :
  centré, posé en y = 0, mis à la taille demandée) : moniteur CRT, clavier, lecteur de disquette,
  processeur, barrette, bureau, chaise, lampe, bibliothèque, fenêtre, tableau de liège, plante,
  tasse, tournevis, boîte de disquettes, cartons. Les pièces à détrompeur restent dessinées ; le
  processeur, la barrette et le lecteur prennent le modèle et gardent leurs repères (point, encoche,
  nappe, plaque du palier). Les textures PBR (`pc/textures/`, ambientCG CC0) habillent le plateau du
  bureau, les murs, le sol, le plateau des pièces et le tapis.
- Une pièce : murs en plâtre, parquet, plafond, plinthes, la fenêtre à gauche (le soleil entre par
  là), la bibliothèque au fond, le tableau de liège au-dessus de l'écran où les étapes sont des
  post-it (barrés quand c'est fait, `machine.etapesMur`), la lampe de bureau (un projecteur qui
  éclaire l'établi), un plafonnier.
- Le rendu : ombres douces, bloom sur ce qui brille (`EffectComposer` + `UnrealBloomPass`,
  réglages `pc.bloom`, `pc.bloomSeuil`), exposition ACES. La qualité : `pc.qualite` 0 auto (les
  30 premières images ou 5 secondes mesurent les images par seconde ; sous 24, le bloom et les
  ombres se coupent), 1 haute, 2 basse ; `?qualite=basse` dans l'adresse force la basse (les tests
  de bout en bout, qui tournent sous un GL logiciel, l'utilisent).
- `tests/e2e/08-pc-3d.test.js` (Kevin, 31/12 : « check for clipping or other 3d bug ») : la
  géométrie de la scène. `machine.solides()` donne les boîtes englobantes monde de toutes les
  pièces, disquettes, éléments du décor, du boîtier et des post-it ; le scénario vérifie qu'aucun
  solide n'en traverse un autre (paires tolérées : une pièce dans son support, le refroidissement
  sur le processeur, le bureau sous tout), que chaque chose repose sur le bureau, le plateau ou le
  sol, que tout tient dans la pièce et que les modèles ont une taille plausible ; que chaque pièce
  du plateau, dans ses quatre rotations, ne touche ni ses voisines ni le bord ; que la machine
  montée tient dans son boîtier sans que celui-ci touche le clavier, l'écran, les disquettes ; que
  chaque cible cliquable est sous le rayon depuis la vue de départ, la machine montée et la vue
  carte mère ; et que les vues cadrent ce qu'elles doivent (`machine.cible` rend null hors du panneau).
  Les proportions (Kevin, 31/12 : « also check for proportion ») : l'unité de la scène vaut 5 cm
  (`UNITE_CM`, la carte mère fait 6 × 5 unités = 30 × 25 cm) et chaque objet a la taille d'un vrai
  à ±35 % : tube 14 pouces, clavier compact de 43 cm, bureau de 160 × 120 × 75 cm, chaise de
  110 cm, lampe de 45 cm, bibliothèque de 160 cm, fenêtre de 150 cm, tableau de 90 cm, plante,
  tasse, tournevis, cartons, disquettes de 9,4 cm, barrette de 13,3 cm, lecteur 3,5 pouces, bloc
  SFX ; le processeur reste plus gros qu'un vrai (lisibilité, entre 0,8 et 1,3 unité). Le scénario
  vérifie aussi les rapports : le clavier fait la largeur du boîtier, l'écran est moins large que
  lui, la disquette entre de peu dans la fente, le dossier de la chaise dépasse le bureau.
- L'écran : un shader de tube cathodique sur la dalle (`pc/js/crt.js`) : bombé (`pc.crtCourbure`),
  lignes de balayage (`pc.crtLignes`), halo, vignettage, la ligne blanche qui s'ouvre à l'allumage.
- Le guide (`pc.guide`) : pièce en main, son support porte un anneau qui respire et un fantôme de
  la pièce posée, en vert.
  
- La caméra : une intro (la caméra entre dans la pièce, une fois par session, `pc.intro`), trois
  vues (établi, carte mère de dessus, écran), l'orbite bornée au-dessus du bureau, et quand on
  prend une pièce la caméra glisse pour cadrer la pièce et son support.
- Les sons (`pc/js/sons.js`, WebAudio synthétisé, `pc.sons`, bouton muet) : clic de prise en main,
  claquement à l'enclenchement, toc au refus, bip du BIOS, ronron du ventilateur qui monte avec la
  température, cliquetis du lecteur, tintement des primes, souffle du boîtier.
- Le juice : la pièce bondit à la prise en main, s'écrase et reprend sa forme à l'enclenchement,
  éclair doré sur le support, poussière (`pc.poussiere`), secousse de caméra au refus et à la chute
  du boîtier (`pc.secousse`), rebond du boîtier, bouton qui s'enfonce, ventilateurs qui démarrent
  en rampe, LED du lecteur qui clignote, compteur de crédits qui tourne, ondes de chaleur au-dessus
  du processeur passé 70 degrés (`pc.chaleurOndes`), carte de la boutique qui s'envole vers la
  scène puis carton qui tombe, s'ouvre et libère la pièce (`machine.livrer`), pièce du plateau qui
  se soulève sous le pointeur.

L'expérience à la souris et au clavier (Kevin, 1/1/2027 : « test the runtime as a human would » ;
page « PC Expérience », tout en A) :
- Les deux gestes marchent : clic sur la pièce puis clic sur son support, ou glisser la pièce du
  plateau jusqu'au support bouton enfoncé (`pointerdown` en capture coupe OrbitControls quand le
  geste part d'une pièce ; relâchée sur sa cible elle se pose, sur un autre support le refus dit
  lequel, ailleurs elle reste en main). L'orbite part du décor ou du vide. Échap, le clic droit, un
  clic hors cible ou un clic sur la pièce tenue la reposent (`machine.reposer()`), et une pièce en
  main ne déclenche rien d'autre (ni l'écran, ni les disquettes, ni les boutons). L'amortissement
  de l'orbite est court (0,15) : la scène s'arrête avec la souris.
- La barre garde la consigne (ce qu'il y a à faire, 70 caractères au plus, une ligne, le texte
  complet au survol) ; les refus et les confirmations passent en toast de 3 s (`passager`). Les mots
  des messages sont sur les boutons : « Allumer » / « Éteindre », les vues « Établi · Carte · Écran »
  (la vue en cours marquée), et sur l'écran « Établi », « Redémarrer », « Éteindre ». Le bouton des
  crédits des modèles est dans le coin de la scène.
- Un mot par chose : la pièce s'appelle par son palier (« Processeur 300 », « Radiateur »,
  « Watercooling ») ; « refroidissement » ne nomme plus que le rayon de la boutique.
- Redémarrer depuis l'établi (le petit bouton de la façade) plonge sur l'écran comme Allumer ; la
  disquette OS insérée dit de redémarrer ; une touche pendant le BIOS arrêté réaffiche sa ligne et
  joue le refus. Les boutons de la façade sortent de 1,5 cm : cliquables sous tous les angles.
- La boutique vend machine allumée (la pièce attend sur le plateau) ; seule la pose demande la
  machine éteinte. Le message d'achat dit le geste (« clique-le, puis l'ancien lecteur ») ou
  d'éteindre si elle tourne.
- Avant l'allumage le panneau de la mémoire dit « La mémoire de la machine s'affiche ici quand elle
  tourne. » ; à l'allumage la grille apparaît et l'onglet passe devant. Le terminal prend la hauteur
  du panneau (police calculée sur la cellule mesurée par xterm, interligne 1,0).
- Le chargement : textures ambientCG réduites à 512 px, sans carte de relief sur le tapis (20 Mo →
  5,5 Mo pour la page entière) ; un bandeau « Chargement du décor… n/N » en bas de la scène
  (`THREE.DefaultLoadingManager`) jusqu'au dernier fichier. Une favicon (SVG en ligne).
- Limite connue, gardée telle quelle (carte k01) : le montage se fait à la souris ; Tab atteint les
  boutons et les onglets, pas la scène 3D.

## Les tests

- `node --test tests/*.test.js` : le moteur (assembleur, machine, bots, cartes, mode libre, sprites).
- `node tests/e2e/run.js [filtre]` : le runtime dans un vrai navigateur (Kevin, 16/12 : un test de
  bout en bout avant de livrer). Démarre un serveur statique et le serveur du tournoi, puis joue
  les scénarios de `tests/e2e/*.test.js` : l'arène (panneaux, icônes, erreurs, limite de taille,
  un match jusqu'à l'écran de fin et le code de validation, pas à pas, menus, adresse, son et
  effets retenus), la caméra (zoom par colonnes, défilement), le mode libre (onglets, programme
  par mode, écran, clavier, sprite, pas de défilement de page), le panneau de debug, la plateforme
  (`tests/harness-plateforme.html` : étapes → mode, carte, bot ; le code `arene{…}` proposé ;
  `ADAPTATEUR=<url du fichier asm-arena.js>`), le tournoi (API complète, rejeu avec caméra
  automatique, page des participants). `CHROME=<chromium>`, `PW_MODULE=<dossier avec
  playwright-core dans node_modules>`, `URL=https://…/runtime/asm-arena/latest/` pour viser une
  instance. `tests/e2e-disposition.js` : les rechargements avec une disposition enregistrée.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html`, `css/style.css` | la page : éditeur, mémoire, scores, dernières instructions |
| `js/vm.js` | l'assembleur, la machine, l'ordonnanceur, les plantages ; sans dépendance |
| `js/bots.js` | les trois bots de la partie 1 |
| `js/ui.js` | l'éditeur, les boutons, la sauvegarde du code (`localStorage`, clés `aa.*`) ; le spectacle vient de `spectacle.js` |
| `js/dessin.js`, `js/spectacle.js`, `js/juice.js`, `css/juice.css` | le dessin de la mémoire et tout le spectacle d'un match (cases qui sautent, caméra, bandeau, barre de territoire, écran de fin, sons, mode muet) : partagés avec le tournoi |
| `js/match.js` | un match sans écran, le suivi (moment décisif, courbe), les rencontres, le classement, le tableau, les visages |
| `js/cartes.js` | les cartes : la plaine, les couloirs (deux murs), la forteresse (une zone à tenir) ; une étape ou un tournoi en choisit une |
| `js/platform.js` | le code de validation `arene{…}` pour la plateforme |
| `tests/vm.test.js` | `npm test` : la machine, les bots, un programme de référence qui bat chaque bot |

Pas de construction : des modules ES servis tels quels.

```sh
npm test                 # node --test
python3 -m http.server 8090   # puis http://localhost:8090/
```

## Intégration dans la plateforme

Servi sous `/runtime/asm-arena/<version>/`. L'adaptateur règle le match de l'étape en cours avec
`window.AsmArena.setMatch({cycles, bot})` (`runtime.params.steps` dans `subject.yaml`). Quand
l'élève gagne contre le bot n et que la plateforme a confié son secret (`window.AsmArena.setSecret`), la page affiche
`arene{12 hex}` = HMAC-SHA256(secret, `asm-arena:<n>`) et émet l'événement `aa:jeton` ; le même
schéma que voxel-world, à déclarer dans `TOKEN_SCHEMES` de `tools/sync_subject.py` et dans un
adaptateur `adapters/asm-arena.js`. Le code de l'élève tourne dans la machine, pas dans le
JavaScript de la page : il ne peut ni lire le secret ni émettre l'événement.

## La plateforme de tournoi

Une deuxième page du même dépôt, sans éditeur ni réglage : `server/server.js` (Node 18+, sans
dépendance) sert `tournoi/` et son API sous `/tournoi/`.

```sh
TOURNOI_ADMIN_PASS=secret DATA_DIR=./server/data node server/server.js   # http://localhost:8080/tournoi/
```

| Page | Qui | Quoi |
|---|---|---|
| `/tournoi/` | les participants | entrer le code du tournoi et un nom, coller son programme, « Charger » ; le classement de la poule, ses rencontres, la finale |
| `/tournoi/admin` | l'organisateur | créer un tournoi (mot de passe `TOURNOI_ADMIN_PASS`, nom, mémoire 64 / 128 / 256, carte, départs au hasard ou fixes, cycles) : il reçoit le code ; « Clore les chargements et lancer la finale », puis « Jouer ce tour devant la salle » ou « Révéler sans jouer » ; retirer un joueur, supprimer le tournoi, copier le lien d'organisateur (`admin?t=CODE&jeton=…`, il donne la main) |
| `/tournoi/rejeu?t=CODE&m=ID` | tout le monde à la fin, chaque joueur pour ses matchs avant | le match rejoué dans l'arène, avec l'animation |

Déroulement : chaque chargement d'un programme rejoue toutes les rencontres de ce joueur
(deux matchs, positions échangées ; 3 points par match gagné, 1 par match nul ; puis les cases).
Recharger est permis tant que la poule est ouverte. La finale prend les 8 premiers (4 ou 2 s'il y
a moins de programmes), têtes de série croisées, élimination directe, tous les tours joués
d'un coup et révélés un par un par l'organisateur. À la fin, tous les matchs se rejouent.

Un tournoi est un fichier JSON dans `DATA_DIR/tournois/<CODE>.json` : joueurs, programmes,
rencontres, et chaque match avec sa graine (tirée ici, jamais envoyée). Le jeton de
l'organisateur est gardé dans le navigateur qui a créé le tournoi (`localStorage`).

### Le spectacle (11 décembre 2026)

`js/juice.js` et `js/spectacle.js` portent tout ce qui fait réagir l'écran, pour l'arène de l'atelier comme pour le tournoi : glissements, nombres qui roulent,
secousse, tampons, toasts, lignes qui glissent (FLIP), confettis, particules, sons de synthèse
(WebAudio, coupés par défaut), musique de match générée (tempo 110 à 160 avec l'avancement,
silence quand le meneur plante, accord final), compte à rebours, et le mode **muet** (bouton
dans la barre de chaque page, mémorisé) qui coupe secousses, zoom, ralenti, confettis et sons.

Le rejeu : écran VS avec les visages, caméra automatique (au lancement elle zoome sur le départ
de chacun puis dézoome ; à chaque action, plantage, clone, appel système, prise de tête, elle
zoome dessus puis revient à la vue d'ensemble ; la molette ou un glisser la rend libre, le bouton
« caméra : auto » la rend), traînée du compteur
ordinal, ralenti automatique sur le moment décisif (dernier changement de tête, repéré par un
passage à blanc) et sur les 60 derniers cycles (battement qui accélère, « FIN »), bandeau de
commentaires (termes exacts, une ligne par événement), barre de territoire partagée, écran de
fin avec plantages, appels système, moment décisif, courbe des cases, la feuille de match
(téléchargeable) et « Revoir le moment décisif ». Mode enchaîné `?file=…&retour=1` : les matchs
d'un tour se jouent l'un après l'autre avec un 3-2-1, puis le tour est révélé et la page revient
à l'organisateur.

Les visages : `empreinte(source)` (js/match.js) donne 12 hex ; `avatar()` (commun.js) en fait un
pixel-art 8 × 8 symétrique. Un programme modifié change de visage.

Participants : fil en direct (toast et flèche de rang quand une rencontre contre toi est jouée),
« Essayer contre le bot 2 » dans la page sans rien envoyer, carte de chaleur de tes cases
(`GET …/joueurs/:id/cases`). Organisateur : « Jouer ce tour devant la salle », podium à trois
marches, mode projecteur mémorisé, reprise d'un tournoi avec son jeton.

### Notes de conception (10 décembre 2026)

Une deuxième page du même dépôt, sans éditeur ni réglage : un tournoi est créé, les
participants rejoignent avec un code, chargent leur programme, les matchs se jouent seuls.
Ce que le moteur doit garantir pour elle :

- **Un match est déterministe.** Le moteur n'utilise jamais la source aléatoire du navigateur.
  Quand le syscall `random` arrivera, il tirera ses nombres d'un générateur à graine.
- **La graine est tirée côté serveur à la création du match, enregistrée avec lui, jamais
  montrée.** Les programmes ne peuvent pas la lire ni la prévoir ; le rejeu la réutilise.
- **Un match se résume à son enregistrement** : les deux programmes, leurs positions de départ,
  le nombre de cycles, la graine. Pas de trace à garder : rejouer, c'est relancer l'arène avec
  l'animation. À la fin du tournoi, tous les matchs peuvent être rejoués.
- **Une rencontre = deux matchs, positions échangées** : celui qui part de la case 0 joue en
  premier à chaque cycle. Score de la rencontre = cases gagnées sur les deux matchs ; un programme
  fautif compte 0.
- Format pressenti : poule en tournoi complet (tous contre tous, calculé à chaque chargement,
  classement affiché, rechargement possible), puis une finale à élimination directe des huit
  premiers, animée au vidéoprojecteur.
