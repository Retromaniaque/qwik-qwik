# Qwik Qwik

Jeu de tuiles multijoueur en ligne (2 à 8 joueurs), inspiré de Qwirkle, pour jouer entre amis dans le navigateur. Projet personnel, sans serveur de jeu : l'hôte d'une partie fait tourner le moteur dans son navigateur et les autres joueurs s'y connectent en pair-à-pair.

## Principes de travail

- Réponds-moi en français. Le code, les noms, les commentaires et les messages de commit sont en anglais. Les textes du jeu sont en français (voir Internationalisation).
- Avance par petites étapes testables. Avant un changement qui touche plusieurs fichiers, résume le plan en quelques lignes et attends mon accord.
- N'ajoute aucune dépendance sans me demander. La liste autorisée est dans « Stack ».
- Si une règle du jeu est ambiguë ou manque dans ce fichier, pose-moi la question au lieu de choisir.
- Quand une décision d'architecture ou de règle change, mets à jour ce fichier dans le même commit.
- Le nom « Qwirkle » est une marque déposée : ne l'utilise ni dans l'interface ni dans les noms publics. Les formes et les couleurs des tuiles sont dessinées par nous.

## Stack

- TypeScript en mode strict (`strict`, `noUncheckedIndexedAccess`). Pas de `any`.
- Svelte 5 (runes) avec Vite, en application monopage statique. Pas de SvelteKit, pas de rendu serveur.
- PeerJS (WebRTC) pour le réseau, avec le service de rencontre public de PeerJS.
- Zod pour valider tous les messages réseau reçus.
- Vitest pour les tests unitaires, fast-check pour les tests de propriétés, Playwright pour quelques tests de bout en bout (plus tard).
- ESLint et Prettier. Une bibliothèque d'internationalisation légère pour Svelte (svelte-i18n ou équivalent), isolée derrière une petite fonction `t()`.
- Navigateurs visés : les deux dernières versions de Chrome, Firefox, Safari et Edge.

## Commandes

À créer dès le départ dans `package.json` :

- `npm run dev` : serveur de développement.
- `npm run build` : version statique dans `dist/`.
- `npm run test` : tests Vitest.
- `npm run lint` et `npm run typecheck`.

Avant de considérer une tâche terminée : `typecheck`, `lint` et `test` passent.

Sous Windows PowerShell, `npm` peut être bloqué par la politique d'exécution des scripts : utiliser `npm.cmd`. La procédure pour essayer le jeu est dans `COMMENT_TESTER.txt` : la mettre à jour dans le même commit dès que la façon de tester change (nouvel écran, nouvelle fonctionnalité jouable, nouvelle commande).

## Architecture

```
src/
  engine/   Règles du jeu. TypeScript pur : aucun DOM, aucun réseau, aucun Svelte.
  net/      PeerJS, protocole de messages, hôte et clients.
  ui/       Composants Svelte : salle d'attente, plateau, main, écrans.
  i18n/     Fichiers de traduction (fr.json d'abord).
  main.ts
```

Règles de dépendance : `engine` n'importe rien d'autre dans le projet. `net` dépend de `engine`. `ui` dépend de `engine` et de `net`. Jamais l'inverse.

### Moteur (`engine`)

- L'état du jeu est une donnée sérialisable en JSON, traitée comme immuable.
- Les actions passent par une fonction pure du type `applyAction(state, action) -> Result<state, GameError>`. Une action invalide renvoie une erreur typée avec un code, elle ne lève pas d'exception.
- Le hasard est injecté : un générateur pseudo-aléatoire initialisé par une graine (pas de `Math.random()` dans le moteur). Une partie se rejoue donc à l'identique à partir de sa configuration, de sa graine et de la liste des actions, ce qui sert aux tests, au débogage et à la reprise.
- Le plateau est **creux** : un objet indexé par clé `"x,y"` vers tuile (et non une `Map`, pour que l'état reste sérialisable en JSON), jamais un tableau de 128 × 128 cases.
- Opérations réservées à l'hôte d'une partie en ligne, dans `admin.ts` (ce ne sont pas des actions de joueur, un client ne peut pas les demander) : `skipTurn` (le tour passe au suivant, sans point), `endGame` (la partie s'arrête avec les scores du moment, **sans** bonus de dernière tuile : personne n'a posé sa dernière tuile), `removePlayer` (ses tuiles retournent dans la pioche, mélangée avec la graine ; le joueur sort de l'ordre des tours ; s'il reste moins de 2 joueurs, la partie s'arrête).
- Le moteur fournit aussi : la liste des cases où une tuile peut être posée, le calcul du score d'un coup, la détection de fin de partie, et `viewFor(state, playerId)` qui produit la vue d'un joueur (sa main, mais seulement le nombre de tuiles des autres et de la pioche). Chaque joueur garde les cases de son dernier coup posé (`lastMove`, vidé par un échange), publiques puisque les tuiles sont sur le plateau.
- Les constantes du jeu (nombre de couleurs, de formes, bonus Qwirkle) sont des paramètres du moteur et non des nombres écrits en dur dans les règles, pour qu'on puisse les changer plus tard.

### Réseau (`net`)

- L'hôte fait autorité. Les clients envoient des **intentions** (poser ces tuiles, échanger celles-ci), jamais un état. L'hôte valide avec le moteur, applique, puis envoie à chacun sa vue personnalisée.
- Les mains des autres joueurs ne quittent jamais l'hôte.
- Tous les messages sont des unions discriminées typées, portent un numéro de version de protocole, et sont validés avec Zod à la réception, côté hôte comme côté client. Un message invalide est ignoré et journalisé, jamais appliqué.
- Identifiant de partie : un code court, avec un préfixe de projet (`qwikqwik-XXXX`) pour éviter les collisions sur le service public. Lien d'invitation : `<adresse du jeu>/#XXXX`.
- L'hôte joue lui-même : son joueur est un client ordinaire, relié à l'hôte par un canal en mémoire (`addLocalConnection`). Les identifiants de joueur (`p1`, `p2`…) sont attribués par l'hôte et distincts des noms affichés.
- Salle d'attente : les joueurs arrivent dans l'ordre (c'est l'ordre des tours), 8 au maximum, noms uniques (sans tenir compte de la casse). Un joueur qui part avant le début perd sa place. Personne ne peut rejoindre une partie commencée, sauf un joueur qui reprend sa place avec son jeton.
- Reconnexion : chaque joueur reçoit un jeton secret stocké dans son navigateur (`localStorage`, clé `qwikqwik.seat`), qui lui réserve sa place. Un joueur dont la connexion tombe retente seul pendant environ une minute. L'hôte sauvegarde la partie commencée (état complet, places, jetons, réglages) dans `localStorage` (clé `qwikqwik.host`) après chaque coup. Après un rechargement, il reprend la partie avec le même code (`Host` construit avec `resume`). Les sauvegardes sont validées avec Zod ; une sauvegarde abîmée est supprimée. Une partie encore dans la salle d'attente n'est pas sauvegardée. Limite connue : deux onglets du même navigateur partagent le stockage, donc un seul onglet par rôle (hôte / invité) pour tester la reprise.
- Contrôles réservés à l'hôte (méthodes de l'hôte, pas des messages) : exclure un joueur (depuis la salle d'attente ou en cours de partie ; l'hôte ne peut pas s'exclure), passer le tour d'un joueur **déconnecté** (refusé tant que le joueur dont c'est le tour est connecté), terminer la partie. Un joueur exclu ne peut pas revenir avec son jeton.
- Un serveur de relais TURN peut être ajouté plus tard par configuration, sans changer le code.

### Interface (`ui`)

- Le plateau est dessiné en SVG. On n'affiche que les tuiles posées, jamais la grille entière : une carte de 128 × 128 reste fluide.
- Déplacement et zoom du plateau à la souris (molette, glisser) et au doigt (pincer, glisser). Utiliser les Pointer Events, pas des événements séparés souris et tactile.
- Pose des tuiles par clic-clic uniquement (on clique une tuile de la main, puis une case du plateau) ; pas de glisser-déposer. Annulation possible avant de valider le coup. Aperçu en direct de la validité du coup et du score. Les cases où une tuile peut être posée ne sont **jamais** mises en évidence (les trouver fait partie du jeu) ; seule la case du milieu est suggérée au tout premier coup.
- Accessibilité : les tuiles se distinguent par leur forme **et** leur couleur ; palette vérifiée pour le daltonisme ; navigation au clavier ; respect de `prefers-reduced-motion`.
- Mode « un seul écran » (étape 2, joueurs qui se passent l'ordinateur) : un écran de passage cache la main entre les tours. Il est propre à ce mode et disparaît en mode réseau, où chaque joueur a son propre écran.
- L'écran de partie tient dans la fenêtre sans faire défiler la page : bandeau en haut (tour, pioche, scores classés du meilleur au moins bon ; les trois premiers rangs sur fond or, argent et bronze, les ex æquo partageant la médaille, aucune couleur à partir du 4e), plateau qui remplit l'espace restant, main et boutons toujours visibles en bas.
- Chaque joueur a une couleur (8 couleurs vives, distinctes des couleurs des tuiles, dans `ui/model/playerColors.ts`) : petit rond à côté de son nom, et anneau de cette couleur autour des tuiles de son dernier coup sur le plateau, sauf pour le joueur devant l'écran (son propre coup n'est pas entouré ; sur un seul écran, c'est le joueur dont c'est le tour). En réseau la couleur suit le numéro de place (`p3` garde sa couleur si un autre joueur part).
- Thème clair et thème sombre : couleurs en variables CSS (`ui/theme.css`, `data-theme` sur `<html>`). Un interrupteur en haut à droite (`ThemeSwitch.svelte`) bascule ; le choix est propre à chaque navigateur (`localStorage`, clé `qwikqwik.theme`), sans message réseau. Par défaut on suit le réglage du système (`prefers-color-scheme`). Les tuiles gardent les mêmes couleurs dans les deux thèmes.
- Taille du texte : `html { font-size: 125% }` et les contrôles de formulaire à 125 % de leur taille par défaut (`ui/theme.css`) ; toutes les tailles sont en `rem`/`em`, jamais en pixels, pour que tout suive.
- Pensé d'abord pour l'ordinateur, mais aucune interaction ne doit dépendre uniquement du survol.

## Règles du jeu

### Configuration par défaut

- 6 couleurs × 6 formes × 3 exemplaires = 108 tuiles.
- Main de 6 tuiles. Carte de 60 × 60. De 2 à 8 joueurs.

### Réglages de l'hôte (salle d'attente)

| Réglage | Défaut | Plage |
|---|---|---|
| Exemplaires par combinaison | 3 | 1 à 6 |
| Taille de la main | 6 | 4 à 8 |
| Taille de la carte (carrée, toujours paire) | 60 | 16 à 128, par pas de 2 |

Le nombre de couleurs et de formes reste à 6 × 6 dans l'interface. Validation de la configuration : le nombre total de tuiles doit couvrir au moins `joueurs × taille de la main`, et la salle d'attente refuse de lancer la partie sinon, avec un message clair. La salle d'attente affiche aussi un avertissement (sans bloquer le lancement) quand la carte est petite par rapport au nombre de tuiles.

### Déroulement

- Chaque joueur pioche sa main au début. Le premier à jouer est celui qui peut former la plus longue ligne valide avec sa seule main, plateau vide et case centrale ignorée (égalité : tirage au sort via la graine). Ensuite on tourne dans l'ordre d'arrivée dans la salle.
- À son tour, un joueur fait **une** de ces actions :
  - **Poser** une ou plusieurs tuiles, toutes dans une même ligne ou une même colonne. Elles doivent être contiguës avec les tuiles déjà posées, sauf au premier coup de la partie (plateau vide), qui peut être posé n'importe où sur la carte : le premier joueur choisit. L'interface met en évidence la case du milieu, `(taille/2, taille/2)` avec des coordonnées à partir de 0 (soit `(30, 30)` pour 60 × 60), comme suggestion seulement : le moteur n'impose aucune case.
  - **Échanger** au moins une tuile avec la pioche : il pioche d'abord, puis remet ses anciennes tuiles dans la pioche. Le tour se termine sans point. Autorisé seulement si la pioche contient au moins autant de tuiles que d'échangées.
  - Il n'y a pas d'action « passer ». Le cas d'un joueur sans aucun coup possible avec la pioche vide est jugé quasi impossible et n'est volontairement pas géré par le moteur (l'hôte peut toujours terminer la partie, voir Réseau).
- Après avoir posé, le joueur repioche pour retrouver sa main pleine, tant qu'il reste des tuiles.
- Les tuiles ne peuvent pas être posées hors de la carte.

### Validité d'une ligne

Une ligne est une suite contiguë d'au moins deux tuiles sur une rangée ou une colonne. Elle est valide si toutes ses tuiles ont la même couleur et des formes toutes différentes, ou la même forme et des couleurs toutes différentes. Elle ne peut donc jamais contenir deux tuiles identiques, et sa longueur maximale est de 6. Un coup n'est valide que si **toutes** les lignes qu'il forme ou prolonge, dans les deux directions, sont valides.

### Score

- Pour chaque ligne touchée par au moins une tuile posée ce tour, on compte 1 point par tuile de la ligne (y compris les tuiles déjà là). Une tuile posée qui appartient à deux lignes compte dans les deux.
- **Qwirkle** : compléter une ligne de 6 tuiles rapporte 6 points de bonus.
- Si la toute première tuile de la partie est posée seule, elle vaut 1 point.

### Fin de partie

La partie s'arrête quand la pioche est vide et qu'un joueur a posé sa dernière tuile : il gagne 6 points de bonus. Le gagnant est celui qui a le plus de points ; en cas d'égalité, les joueurs sont ex æquo. Si l'hôte termine la partie à la main (mode en ligne), le classement se fait sur les scores du moment, sans bonus.

## Internationalisation

- Aucun texte visible en dur dans les composants : tout passe par des clés de traduction (`t('lobby.start')`) définies dans `src/i18n/fr.json`.
- Le français est la seule langue pour l'instant, mais l'ajout d'une langue ne doit demander que d'ajouter un fichier.
- Les messages d'erreur du moteur sont des codes (`INVALID_LINE`, `NOT_YOUR_TURN`…) ; c'est l'interface qui les traduit.

## Qualité

- Le moteur est testé de façon exhaustive avec Vitest : placements valides et invalides, lignes croisées, scores, Qwirkle, premier coup, échange, fin de partie, bords de carte.
- Tests de propriétés (fast-check) sur des parties jouées au hasard : aucune tuile n'est jamais créée ni perdue (pioche + mains + plateau = total), aucune ligne du plateau n'est jamais invalide, le score ne diminue jamais, la partie rejouée avec la même graine donne le même résultat.
- Les tests du réseau utilisent un faux canal en mémoire, pas de vrai PeerJS.
- Fichiers de test à côté du code : `rules.ts` et `rules.test.ts`.
- Petites fonctions, noms explicites, pas de logique de règles dans les composants Svelte.
- Commits au format Conventional Commits (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`), un commit par étape qui fonctionne. Pas de ligne `Co-Authored-By` (ni autre mention de Claude) dans les messages de commit.

## Publication

- Site statique : `dist/` publié sur GitHub Pages (dépôt public `Retromaniaque/qwik-qwik`, adresse `https://retromaniaque.github.io/qwik-qwik/`). L'option `base` de Vite est `./` (chemins relatifs), ce qui marche dans le sous-dossier de GitHub Pages. Le workflow `.github/workflows/pages.yml` lance `typecheck`, `lint`, `test` puis `build` à chaque envoi sur `main`, et ne publie que si tout passe.
- Aucun secret dans le dépôt. Si un relais TURN est ajouté, ses identifiants viennent d'une variable d'environnement au moment du build.

## Feuille de route

1. Moteur et tests. **Fait.**
2. Interface sur un seul écran (les joueurs se passent l'ordinateur, avec un écran qui cache la main entre les tours). **Presque fait** : jouable de bout en bout ; l'accessibilité au clavier (viser une case du plateau, libellés pour lecteurs d'écran, `prefers-reduced-motion`) est reportée à plus tard.
3. Salle d'attente et réglages de l'hôte. **Fait** pour les réglages (écran de démarrage, avertissement de carte petite sous 4 cases par tuile) ; la liste des joueurs connectés viendra avec le réseau.
4. Réseau : création de partie, lien d'invitation, synchronisation, reconnexion, reprise. **Fait** (reste à vérifier avec de vrais joueurs sur des ordinateurs différents, ce qui demande la publication).
5. Finitions : animations, sons, accessibilité, mobile.
6. Publication. **Faite** : le jeu est en ligne sur GitHub Pages (voir « Publication »). Reste à le tester avec de vrais joueurs sur des ordinateurs différents.

Hors périmètre pour l'instant, mais l'architecture ne doit pas l'empêcher : classement, joueurs contrôlés par l'ordinateur, comptes, serveur central.
