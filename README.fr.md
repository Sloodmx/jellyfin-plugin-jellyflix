<img src="assets/icon.svg" alt="" width="96" height="96">

# Jellyflix

[English](README.md) | **Français**

**Un habillage façon service de streaming pour le client web de Jellyfin, livré sous forme de plugin serveur.** Installez-le une fois sur le serveur : tous les navigateurs, ainsi que les applications officielles qui chargent le client web depuis le serveur, prennent le nouveau look. Rien à installer côté client ; désactivez le plugin et l'interface d'origine revient au prochain chargement de page. Le seul fichier écrit par le plugin est un petit fichier de préférences par utilisateur, dans son propre dossier de données.

Non affilié à Netflix, Inc., à The Movie Database (TMDb) ni au projet Jellyfin.

![Accueil](assets/screens/home.webp)

| Aperçu au survol | Top 10 |
|---|---|
| ![Aperçu au survol](assets/screens/preview.webp) | ![Top 10](assets/screens/top10.webp) |

| Détails | Ma liste |
|---|---|
| ![Détails](assets/screens/details.webp) | ![Ma liste](assets/screens/mylist.webp) |

| Bibliothèque | Connexion |
|---|---|
| ![Bibliothèque](assets/screens/library.webp) | ![Connexion](assets/screens/login.webp) |

| Lecteur (en pause) | Téléphone |
|---|---|
| ![Lecteur en pause](assets/screens/player.webp) | ![Téléphone](assets/screens/phone.webp) |

| Réglages |
|---|
| ![Réglages](assets/screens/settings.webp) |

## Fonctionnalités

### Apparence et navigation
- Mise en page façon Netflix : barre de navigation en haut (barre d'onglets en bas sur téléphone), palette sombre, une couleur d'accent (le rouge Netflix `#e50914` par défaut) appliquée à toute l'interface, police Inter intégrée.
- Ordre de navigation : Films, Séries, Ma liste, puis les onglets ajoutés par le plugin Custom Tabs. Les collections sont masquées.
- Personnalisation de la marque : votre nom ou votre logo en haut à gauche et sur la page de connexion.
- Bouton Retour dans la barre du haut, glissement depuis le bord pour revenir en arrière sur téléphone, logo servant de bouton Accueil.
- Recherche dans l'en-tête qui garde le focus pendant la saisie.

### Accueil
- Bandeau (billboard) avec le logo du titre, Lecture, Plus d'infos et Ma liste, bande-annonce muette en option (carte affiche sur téléphone). Le bandeau respecte les animations réduites : avec `prefers-reduced-motion`, il ne défile pas tout seul et ne lance pas de bande-annonce, et il s'arrête tant que la souris ou le focus clavier est dessus.
- Rangées d'affiches pleine largeur : Continuer à regarder, Nouveaux films / Nouvelles séries, Top 10, rangée saisonnière, À venir cette semaine, Ma liste, Parce que vous avez regardé, Parce que vous avez aimé, Nouveaux épisodes, une rangée « La sélection » et des rangées par genre. **Chaque rangée intégrée** - y compris Continuer à regarder, Nouveaux films / Nouvelles séries, À venir cette semaine et La sélection - peut être cochée/décochée et réordonnée dans les réglages. Des **rangées recettes** optionnelles (4K et HDR, Dolby Vision, Pépites cachées, Court et sympa, Séries qui reviennent, Nouveautés du mois, Acclamé par la critique, Tendances de la semaine) peuvent être activées dans l'onglet Rangées.
- **Flèches de rangée façon Netflix** : la dernière affiche affichée devient la première après un clic, avec un défilement fluide. Molette + Maj et défilement du pavé tactile sur ordinateur, balayage à élan libre sur téléphone.
- **Top 10** : ce qui est tendance sur TMDb en ce moment — tendances du jour, de la semaine et films/séries populaires — présents dans votre bibliothèque (récupérés côté serveur et rafraîchis toutes les heures ; les tendances du jour passent avant celles de la semaine, qui passent avant les populaires), complétés par les titres les plus lus uniquement s'il y a moins de 10 correspondances dans la bibliothèque. Sur une seule ligne sur ordinateur, grands chiffres évidés. La source **Tendances** nécessite une clé API TMDb v3 fournie par l'administrateur (`TmdbApiKey`) ; sans clé (ou si TMDb est injoignable), la rangée se rabat sur les titres les plus lus du serveur. Choisissez **Local** pour ne jamais interroger TMDb.
- **Rangée saisonnière** : Noël en décembre, Halloween en octobre, Saint-Valentin, Pâques et été, à partir des tags/mots-clés des métadonnées (deux mots-clés correspondants ou la fête dans le titre, pour qu'un film avec une seule scène de Noël reste exclu).
- **Rangée « La sélection »** : ajoutez un tag aux films ou séries (Modifier les métadonnées > Tags) pour leur donner leur propre rangée.
- **À venir cette semaine** : les épisodes à venir des séries suivies dans les 7 prochains jours, avec pastille de date, code d'épisode et bouton **Tout voir** qui ouvre le calendrier de la semaine.
- **Badges prochain épisode** : les cartes de séries affichent la date du prochain épisode à venir (« Aujourd'hui », « Demain » ou la date courte), avec saison, épisode et titre dans l'infobulle.
- Continuer à regarder contient les titres en cours et l'épisode suivant de chaque série commencée, du plus récent au plus ancien.
- Badges : ruban « Ajout récent », coche « vu », temps restant sur Continuer à regarder.

### Aperçu au survol (ordinateur)
- Survoler une affiche ouvre une carte avec l'image de fond, le logo du titre, l'année, la note, la durée, l'heure de fin et la qualité.
- Actions rapides : Lecture / Reprendre, Ma liste (+ qui devient ✓ quand le titre est dans la liste), vu (coche blanche), Retirer de Continuer à regarder, le menu de l'élément Jellyfin et Plus d'infos.
- S'ouvre même quand le pointeur était déjà sur l'affiche (après un défilement ou un rechargement).

### Ma liste
- **Ma liste est la liste des Favoris de Jellyfin** (la même que le cœur natif de Jellyfin et l'onglet Favoris) : elle reste donc synchronisée entre les applications et appareils Jellyfin. Rien de nouveau n'est stocké.
- Le bouton affiche **+** pour ajouter et **✓** quand le titre est dans la liste. Désactiver **Boutons Ma liste** masque les boutons sur le bandeau, dans les aperçus au survol et dans les titres similaires.
- Une vraie page de liste comme Films et Séries : grand titre avec le nombre de titres, Tout lire, Mélanger, tri et filtres, films et séries sous leurs propres titres.

### Bibliothèques
- Pages Films et Séries avec une grille d'affiches propre, le menu d'affichage (Films, Suggestions, Genres...) en chevron à côté du titre, sans boutons par-dessus les affiches (l'aperçu au survol s'en charge).

### Page de détails
- Logo du titre par-dessus l'image de fond (les titres localisé et original sont masqués quand un logo existe), badges qualité (4K, HDR, Dolby Vision, Atmos, DTS:X, 5.1, CC), heure de fin.
- Quand un titre a plusieurs versions, un **sélecteur de version/source** permet de choisir (par exemple 4K, 1080p ou Director's Cut).
- « Lire S1:E4 » sur les séries, liste d'épisodes repensée avec flou anti-spoiler en option (appliqué à la liste repensée) et cases « vu ». Les fichiers multi-épisodes sont libellés avec leur plage (`S01E01-E02`) ; les séries quotidiennes/par date sont libellées par date de diffusion lorsqu'elles n'ont pas de numéro d'épisode.
- Si la liste d'épisodes ne se charge pas, un état d'erreur avec un bouton **Réessayer** s'affiche au lieu d'une page vide.
- Épisodes à venir : la liste des épisodes d'une série affiche les épisodes non diffusés en cartes pointillées avec la date de diffusion, un badge **À VENIR** et le nombre de jours restants ; ils ne sont pas lisibles et ne comptent pas dans les totaux vus. Les épisodes viennent des épisodes virtuels non diffusés de Jellyfin s'ils existent ; sinon, si l'administrateur a renseigné `TmdbApiKey`, le plugin les récupère directement depuis TMDb. La série doit avoir un identifiant TMDb (via les métadonnées).
- Épisodes manquants : les épisodes déjà diffusés mais absents de la bibliothèque apparaissent en cartes ambre avec leur date de diffusion, ne sont jamais lisibles ni comptés dans les totaux vus, et sont regroupés lorsque plus de 3 épisodes consécutifs manquent (développer/replier la pile). Si Jellyfin Enhanced/Seerr est installé, un bouton **Demander** demande cette saison via l'identifiant TMDb de la série.

### Lecteur
- Commandes repensées, bouton Passer et carte du prochain épisode ; audio et sous-titres sont dans le menu Paramètres.
- Menu qualité avec une ligne par résolution (« 1080p », « 720p »), qui prend son meilleur débit ; la ligne active indique la résolution réellement affichée, et pistes audio correctement étiquetées (plus de mauvais libellé audio).
- Qualité réactive au buffering : après des blocages significatifs répétés (ou un seul blocage long) en lecture automatique, le lecteur baisse le débit et affiche une action **Rétablir**. La limite temporaire est mémorisée par utilisateur jusqu'à 2 heures et peut être rétablie à tout moment. Elle ne remplace jamais une qualité choisie à la main et demande un compte autorisé à transcoder la vidéo.
- Écran plein écran **À suivre** lorsque l'invite native du prochain épisode apparaît : arrière-plan, série et épisode, date de diffusion, résumé, compte à rebours, Lecture et Voir le générique.
- Les doublages français sont distingués quand les fichiers le permettent : « French (VFQ) », « French (VFF) », « French (VFI) ».
- Écran de pause avec le logo du titre, le résumé et l'heure de fin.

### Page de connexion
- Carte sombre centrée par-dessus l'écran de démarrage Jellyfin (ou un mur d'affiches en option).
- Compatible avec les gestionnaires de mots de passe, lien externe « Mot de passe oublié » en option.
- Le mur d'affiches est **désactivé par défaut**, optionnel, et n'apparaît que sur la page de connexion publique, pour les visiteurs non connectés. Il affiche des affiches aléatoires des bibliothèques de films et séries que vous avez choisies (notes supérieures à 13 exclues) ; aucune affiche n'est affichée tant qu'aucune bibliothèque n'est sélectionnée dans `PosterWallLibraryIds`.

### Compatibilité avec d'autres plugins
- **Jellyfin Enhanced (Seerr)** : la page Recommandations s'intègre à l'habillage (pas de titre en double, pastilles de filtre lisibles, pas de bande collante), et les pages studio, réseau et genre s'ouvrent correctement depuis un onglet Custom Tabs.
- **Custom Tabs** : ses onglets apparaissent dans la navigation Jellyflix.
- **Cohabitation** : les modifications du DOM sont protégées pour que les plugins qui touchent aussi au client web (File Transformation, GetAvatar, etc.) continuent de fonctionner. En cas de conflit, signalez-le avec la liste de vos plugins.

### Pensé pour chaque utilisateur

- **Version audio** : français québécois (VFQ), français de France (VFF) ou version originale, choisie une fois dans le menu du profil. Le serveur l'applique, donc les applis TV et mobiles suivent aussi. Une version par défaut côté serveur peut être définie pour les utilisateurs qui n'ont rien choisi.
- **Pouces en l'air / en bas** : les mentions « J'aime » alimentent une rangée « Parce que vous avez aimé » ; un pouce en bas exclut le titre des suggestions. Demandé une fois à la fin d'un film ou d'une série.
- **Historique de visionnage** par jour, avec une coche pour retirer ou remettre un titre.
- **Calendrier** : vue pleine semaine (lundi à dimanche) de tout ce qui sort, groupé par jour. **Tout** réunit les épisodes de toutes les séries de votre bibliothèque, ce que **Radarr et Sonarr** attendent, avec leurs dates et une coche une fois téléchargé, et vos propres demandes. Les titres pas encore sur le serveur sont en simple contour et ouvrent leur page de demande (Seerr), sinon leur page TMDb. **Mes demandes** ne garde que ce que vous avez demandé dans Seerr. Radarr, Sonarr et Seerr sont lus à travers [Jellyfin Enhanced](https://github.com/n00bcodr/Jellyfin-Enhanced), où se règlent leurs adresses et leurs clés : Jellyflix n'en stocke aucune. Sans Radarr ni Sonarr, les films (cinéma et numérique, pour le pays réglé dans Jellyfin) et les séries de fiction populaires annoncés par TMDb prennent leur place ; les titres peu connus sont écartés. Le sélecteur liste les bibliothèques de séries et de films ; une bibliothèque de films montre tous les films à venir. Les données TMDb nécessitent une clé API TMDb. Les comptes avec contrôle parental ne voient que les titres de la bibliothèque. **Tout voir** depuis la rangée À venir cette semaine l'ouvre.
- **Taste Seed** : « Affiner mes recommandations » dans le menu du profil permet de choisir au moins 3 titres aimés ; ils sont enregistrés comme pouces levés Jellyfin pour amorcer vos recommandations.
- **Guide de bienvenue** : des pages que vous écrivez vous-même (installer l'application sur son téléphone, où demander un film...), affichées dans une pop-up à la première connexion de chaque utilisateur.
- **« Êtes-vous toujours là ? »** après 3 épisodes sans interaction, réglable ou désactivable.
- **Isolation par utilisateur** : les préférences sont enregistrées dans `DataPath/jellyflix/users.json` (déplacées automatiquement depuis l'ancien emplacement) et les caches sont isolés par utilisateur connecté ; les choix d'un utilisateur n'apparaissent jamais chez un autre.

### Téléphones et télévisions
- Téléphones : détails empilés, bouton Lecture pleine largeur, barre d'onglets en bas, chiffres du Top 10 lisibles.
- **Mise en page TV** (application LG webOS, navigateurs TV) : une interface « dix pieds » pensée pour la télécommande. Bandeau plein écran, puis rangées avec l'image, le logo et le résumé du titre sélectionné au-dessus, un menu du haut avec recherche, bibliothèques, horloge et profil, et des rangées qui se souviennent de votre position. **L'application LG webOS charge le client web depuis votre serveur** : le script du plugin y est donc injecté automatiquement et aucune importation CSS n'est nécessaire.
- **Application Samsung (Tizen)** : elle embarque sa propre copie du client web et ne peut pas recevoir le script ; elle utilise donc une version 100 % CSS, importée via le CSS personnalisé de Jellyfin - voir [Applications TV (Samsung Tizen)](#applications-tv-samsung-tizen).
- Les animations réduites sont respectées partout : les transitions sont supprimées, le bandeau ne défile pas tout seul et ne lance pas de bande-annonce.

### Confidentialité et autorisations
- Option : empêcher les non-administrateurs de changer leur photo de profil (bouton masqué et le serveur refuse l'envoi/suppression).
- La liste des comptes sur la page de connexion est masquée par défaut.
- Aucune analyse ni aucun suivi ; voir [Confidentialité](#confidentialité) pour la liste complète des requêtes réseau.

## Compatibilité

- **Jellyfin 12.4+** (`targetAbi: 12.4.0.0` dans `build.yaml`, compilé contre les paquets Jellyfin 12.4 et .NET 10). Consultez `build.yaml` pour le `targetAbi` exact de la version installée. La suite visuelle tourne sur Jellyfin 12.4 ; les serveurs Jellyfin 12.0 à 12.3 et 10.11 ne sont pas pris en charge.
- Restylé : le **client web** servi par Jellyfin, dans les navigateurs et les applications officielles qui le chargent depuis le serveur (Jellyfin pour Android, Jellyfin pour iOS, Jellyfin Media Player, l'application LG webOS).
- Partiellement restylé : les applications TV qui embarquent leur propre copie du client web (Samsung Tizen), via le CSS personnalisé de Jellyfin (voir ci-dessous).
- Non concernées : les applications entièrement natives (Android TV, Google TV, Swiftfin, Roku...) dessinent leur propre interface. Jellyflix ne dessine aucune interface native.
- Mises en page : conçu pour les mises en page **Modern**, **Legacy** et **TV** (`layout-tv`) de Jellyfin.
- Prend en charge le plugin **Custom Tabs** : ses onglets apparaissent dans la navigation Jellyflix.
- Mise à niveau depuis **Amberfin** (ancien nom, jusqu'à 1.1.1.0) : les réglages sont repris automatiquement au premier démarrage ; l'ancien dossier de plugin `Amberfin_*` peut ensuite être supprimé.

## Installation

### Depuis le dépôt de plugins (recommandé)

1. Tableau de bord > Plugins > Dépôts > **+**, puis ajoutez :
   ```
   https://raw.githubusercontent.com/Sloodmx/jellyfin-plugin-jellyflix/manifest/manifest.json
   ```
2. Tableau de bord > Plugins > Catalogue > **Jellyflix** > Installer.
3. Redémarrez Jellyfin, puis rechargez la page web (Ctrl+F5).

Les mises à jour apparaissent ensuite dans le catalogue comme pour tout plugin.

### Manuellement

1. Téléchargez `jellyflix_<version>.zip` depuis les [versions publiées](https://github.com/Sloodmx/jellyfin-plugin-jellyflix/releases).
2. Décompressez **tout le zip** dans `<config>/plugins/Jellyflix_<version>/` : il contient `Jellyfin.Plugin.Jellyflix.dll` ainsi que `LICENSE`, `THIRD_PARTY_NOTICES.txt` et `Inter-LICENSE.txt`.
3. Redémarrez Jellyfin et rechargez la page web (Ctrl+F5).

### Mises à jour intégrées (Latest / Dev)

Le catalogue de plugins Jellyfin ne suit que les versions stables. Jellyflix propose aussi un bouton de mise à jour administrateur pour un canal `dev` :

1. Tableau de bord > Plugins > Jellyflix > **Avancé** > **Plugin updates**.
2. Choisissez **Update channel** : **Latest stable release** ou **Dev build (GitHub dev-latest)**.
3. Cliquez sur **Check for updates**, puis **Install update** lorsqu'une build est proposée.
4. Redémarrez Jellyfin pour charger la nouvelle DLL du plugin.

Rien n'est téléchargé ni installé automatiquement. Le canal `dev` pointe vers la pré-version glissante `dev-latest` construite depuis la branche `dev` (affichée `v1.4.0.3-dev`, alors qu'une version stable est `v1.4.0.3` ; la page des plugins de Jellyfin ne montre que le numéro. Le plugin compare l'empreinte de la DLL). Avant de remplacer les fichiers, le plugin enregistre une sauvegarde ZIP du dossier actuel dans `<DataPath>/jellyflix/backups/`. Le dossier du plugin doit être accessible en écriture par Jellyfin ; en Docker, corrigez éventuellement les droits si le bouton signale une erreur d'écriture.

## Applications TV (Samsung Tizen)

L'application Samsung Tizen embarque sa propre copie du client web ; le script du plugin ne peut donc pas y être injecté. Elle applique en revanche le CSS personnalisé de Jellyfin, et le plugin fournit pour ce cas une version 100 % CSS de l'habillage. (L'**application LG webOS charge le client web depuis votre serveur** : elle reçoit donc le script automatiquement et n'a **pas** besoin de cette importation. C'est aussi vrai pour toute application ou navigateur TV qui charge le client web de votre serveur.)

1. Tableau de bord > Général (Branding) > **CSS personnalisé**, ajoutez cette ligne (utilisez l'adresse par laquelle la TV accède au serveur) :
   ```css
   @import url("https://votre-serveur.example/Jellyflix/tv.css");
   ```
2. Enregistrez et redémarrez l'application sur la TV.

N'utilisez cette importation que pour les applications TV qui **ne peuvent pas charger le client web depuis votre serveur** et ne reçoivent donc pas le script injecté. La feuille de style est limitée à la mise en page TV : les navigateurs ne sont pas affectés. Elle restyle les couleurs, polices, cartes, pages de détails et le lecteur ; les parties construites par le script (bandeau, rangées streaming, Top 10, aperçu au survol) nécessitent le script. Elle fonctionne aussi quand **Activer l'habillage** est décoché.

Les images de fond de l'accueil et des pages de détails s'affichent d'elles-mêmes, sans rien régler sur la TV, dès qu'un utilisateur s'est connecté depuis la même adresse IP au cours des 30 derniers jours. Après la toute première connexion, ou si l'adresse IP change, fermez puis rouvrez l'application. Un titre ajouté pendant que l'application est ouverte reçoit son image au prochain lancement. Derrière un reverse proxy, réglez d'abord les **proxys connus** de Jellyfin : sinon tous les visiteurs semblent avoir la même adresse et recevraient les images. **Title art in TV apps**, dans l'onglet Avancé, les désactive (voir [Confidentialité](#confidentialité)).

## Réglages

Tableau de bord > Plugins > Jellyflix. La page est découpée en onglets (Marque, Accueil, Rangées, Détails, Lecteur, Connexion, Guide, Avancé). Les modifications s'appliquent au prochain chargement de page (F5), sans redémarrage.

| Réglage | Défaut | Description |
|---|---|---|
| **Marque** | | |
| Nom de la marque | vide | Texte affiché en haut à gauche et sur la page de connexion. Vide = nom du serveur. |
| URL du logo | vide | Image optionnelle (https://... ou /chemin) affichée à la place du nom. Les URL http(s) absolues sont récupérées et mises en cache côté serveur par le plugin (voir [Confidentialité](#confidentialité)). |
| Hauteur du logo (px) | `44` | Hauteur du logo dans la barre du haut et sur la page de connexion (plafonnée sur téléphone). |
| Couleur d'accent | `#e50914` | Couleur d'accent utilisée partout : boutons, barres de progression, focus, surbrillances. |
| Taille des affiches | Moyenne | Taille des cartes dans les rangées et les bibliothèques. |
| **Accueil** | | |
| Bandeau | activé | Grand titre mis en avant en haut de l'accueil. |
| Bandeau sur téléphone aussi | désactivé | Carte bandeau façon affiche sur les écrans de 800 px de large ou moins. |
| Titres du bandeau | Ajouts récents | Source des titres du bandeau (ajouts récents, aléatoire, aléatoire non vus). |
| Nombre de titres du bandeau | `8` | Nombre de titres qui défilent dans le bandeau. |
| Secondes par titre | `9` | Délai avant de passer au titre suivant. |
| Lire les bandes-annonces dans le bandeau (`HeroTrailers`) | **désactivé** | Bande-annonce YouTube muette optionnelle (`youtube-nocookie.com`), ordinateur uniquement, jamais avec animations réduites. Transmet l'IP du visiteur et le domaine de votre serveur à YouTube - voir [Confidentialité](#confidentialité). |
| Rangées façon streaming | activé | Remplace les sections d'accueil d'origine par des rangées pleine largeur. |
| Masquer les grandes tuiles de bibliothèques | activé | Le menu du haut liste déjà les bibliothèques. Ne s'applique que si les rangées façon streaming sont désactivées. |
| Aperçu au survol | activé | Ordinateur uniquement : survoler une carte ouvre l'aperçu avec détails et actions rapides. |
| Boutons Ma liste | activé | Ajoute les boutons + / ✓ sur le bandeau, dans les aperçus et dans les titres similaires. Désactivé = masqués partout. |
| Durée du badge NOUVEAU (jours) | `7` | Les titres ajoutés depuis N jours ont un ruban. 0 le désactive. |
| Point sur les titres non vus | désactivé | Petit point de couleur sur les films et épisodes non vus. |
| **Rangées** | | |
| Liste des rangées | toutes activées | Cochez/décochez chaque rangée et réglez l'ordre avec les flèches : Continuer à regarder (`RowContinue`), Nouveaux films / Nouvelles séries (`RowLatest`), Top 10, Rangée saisonnière, Ma liste, Parce que vous avez regardé, Parce que vous avez aimé, Nouveaux épisodes, La sélection (`RowFeatured`), À venir cette semaine (`RowComing`), Rangées par genre. Désactiver Continuer à regarder masque la rangée sans toucher aux données de reprise Jellyfin. |
| Rangées d'accueil supplémentaires (recettes) (`RowRecipes`) | aucune | Rangées optionnelles construites depuis votre bibliothèque, dans l'ordre d'affichage : 4K et HDR (`4k`), Dolby Vision (`dv`), Pépites cachées (`hidden`), Court et sympa (`short`), Séries qui reviennent (`returning`), Nouveautés du mois (`newmonth`), Acclamé par la critique (`acclaimed`), Tendances de la semaine (`trending`, nécessite une clé API TMDb). |
| Source du Top 10 | Tendances | **Tendances** : tendances TMDb du jour et de la semaine plus films et séries populaires présents dans la bibliothèque, classés avec les tendances du jour en premier, puis la semaine et les populaires, complétés par les titres les plus lus si nécessaire (nécessite une clé API TMDb, voir ci-dessous ; se rabat sur les lectures locales si TMDb est injoignable ou sans clé). **Local** : titres les plus lus sur ce serveur. |
| Nombre de rangées par genre | `3` | Combien de rangées de genre afficher. |
| Tag de la sélection | `jellyflix-featured` | Ajoutez ce tag aux films ou séries (Modifier les métadonnées > Tags) pour les afficher dans une rangée. Vide = rangée masquée. |
| Titre de la sélection | vide | Vide = « La sélection » dans la langue de l'utilisateur. |
| **Détails** | | |
| Liste d'épisodes repensée | activé | Vignettes, durées et résumés sur les pages de séries et de saisons. |
| Flouter les vignettes des épisodes non vus | désactivé | Révélées au survol ou au focus ; s'applique à la liste d'épisodes repensée. |
| Flouter aussi les résumés non vus | désactivé | Uniquement si le flou des vignettes est activé. |
| **Lecteur** | | |
| Commandes du lecteur repensées | activé | Barre de lecture, boutons, passer le générique et carte du prochain épisode. |
| Écran de pause | activé | Affiche le titre, le résumé et l'heure de fin après une pause prolongée. |
| Délai de l'écran de pause (secondes) | `10` | Durée de pause avant l'apparition de l'écran de pause. |
| Version audio par défaut | Automatique | Français québécois (VFQ), français de France (VFF) ou version originale pour les utilisateurs qui n'ont pas choisi. Chacun peut changer la sienne dans le menu du profil. |
| **Connexion** | | |
| Arrière-plan | Jellyfin par défaut | Écran de démarrage Jellyfin, arrière-plan uni ou mur d'affiches (affiches aléatoires, notes supérieures à 13 exclues). |
| Bibliothèques du mur d'affiches (`PosterWallLibraryIds`) | vide (aucune affiche) | Bibliothèques dont les affiches peuvent apparaître sur le mur d'affiches optionnel de la page de connexion. Vide = aucune affiche (défaut sûr) ; sélectionnez au moins une bibliothèque pour activer le mur. Saisissez les identifiants séparés par des virgules : ouvrez une bibliothèque, son identifiant est la valeur `topParentId` ou `parentId` dans la barre d'adresse. |
| Lien « Mot de passe oublié » | vide | Page https:// optionnelle (par exemple un portail LDAP en libre-service). Vide = procédure Jellyfin d'origine. |
| Afficher les tuiles de comptes (« Qui regarde ? ») | désactivé | Désactivé : demande toujours identifiant et mot de passe. Activé : les utilisateurs non masqués de l'écran de connexion apparaissent en tuiles. |
| Masquer le bouton de photo de profil | désactivé | Masque les boutons d'image du profil et fait refuser par le serveur les envois/suppressions des non-administrateurs. |
| **Guide** | | |
| Afficher le guide à la première connexion (`WelcomeEnabled`) | désactivé | Ouvre les pages ci-dessous une fois par utilisateur, sur l'accueil, quel que soit le premier appareil utilisé. Le guide reste dans le menu du profil. |
| Pages (`WelcomePages`) | aucune | Jusqu'à 12 pages, chacune avec un titre, un texte, une image facultative et jusqu'à deux boutons. On peut les cocher, les réordonner, les supprimer et voir un aperçu. `{server}` dans le texte devient l'adresse à laquelle l'utilisateur est connecté. Des pages toutes prêtes pour l'application mobile et les demandes s'ajoutent en un clic. |
| Le montrer de nouveau à tous | - | À cocher avant d'enregistrer pour rouvrir le guide une fois chez ceux qui l'ont déjà fermé. |
| **Avancé** | | |
| Activer l'habillage | activé | Désactivez pour retrouver le client web d'origine sans désinstaller. |
| Recherche dans l'en-tête | activé | Icône de recherche dans la barre du haut ouvrant un champ de recherche. |
| Images de fond des applications TV (`TvArt`) | activé | Pour les TV qui utilisent la ligne d'importation `tv.css` : image de fond sur l'accueil et les pages de détails. Envoyées seulement aux adresses IP depuis lesquelles un utilisateur s'est connecté - voir [Confidentialité](#confidentialité). |
| Canal de mise à jour (`UpdateChannel`) | `latest` | `latest` : versions stables GitHub. `dev` : build glissante de la branche `dev` (`dev-latest`). Utilisé uniquement par les boutons **Check for updates** / **Install update** situés dessous ; aucune mise à jour automatique. |

**Clé API TMDb (`TmdbApiKey`) :** clé API TMDb v3 optionnelle, utilisée **côté serveur** pour la source Tendances du Top 10, la recette Tendances de la semaine, le calendrier et les prochains épisodes, et pour récupérer les épisodes à venir ou manquants d'une série quand Jellyfin n'a pas d'épisodes virtuels. Elle reste sur le serveur, n'est jamais envoyée aux navigateurs ni incluse dans `/Jellyflix/Config`. Nécessaire pour le Top 10 Tendances et les recherches directes TMDb ; sans elle (ou si la clé est refusée), la rangée se rabat sur les titres locaux les plus lus et la liste d'épisodes, le calendrier et les badges prochain épisode montrent seulement ce que Jellyfin connaît déjà.

## Confidentialité

Jellyflix n'utilise **aucune analyse, télémétrie, publicité ni suivi**, et ne pose aucun cookie lui-même. Les points ci-dessous listent chaque requête réseau et point d'accès public ajoutés par le plugin.

- **Les bandes-annonces sont désactivées par défaut et optionnelles.** Si un administrateur active **Lire les bandes-annonces dans le bandeau** (`HeroTrailers`, onglet Accueil), les navigateurs d'ordinateur chargent une iframe YouTube muette depuis `https://www.youtube-nocookie.com/embed/...`. Cette requête connecte le navigateur du visiteur à YouTube/Google, qui reçoit au minimum **l'adresse IP du visiteur** et le **domaine/origine de votre serveur Jellyfin** (`Referer`/`Origin` HTTP), ainsi que les données de requête habituelles comme le user-agent. Selon la politique de YouTube, des cookies ou le stockage local peuvent aussi être utilisés. Les bandes-annonces ne se chargent jamais sur téléphone ni dans la mise en page TV, et sont ignorées si le visiteur préfère les animations réduites. Laissez l'option désactivée si vous ne voulez aucune requête vers YouTube. Les conditions et la politique de confidentialité de YouTube/Google s'appliquent à cette requête.
- **Proxy du logo (côté serveur).** Quand `BrandLogoUrl` est une adresse `http(s)` absolue, le navigateur ne la charge pas directement : le serveur du plugin récupère uniquement cette URL configurée (`GET /Jellyflix/BrandLogo`), vérifie que c'est une image de 5 Mo maximum, la met en cache et la sert. Ce n'est **pas un proxy ouvert** et il ne récupère aucune autre URL. C'est le serveur du plugin qui fait la requête sortante : l'hébergeur du logo voit l'IP du serveur, pas celle de chaque visiteur.
- **Tendances TMDb, calendrier et épisodes à venir/manquants (côté serveur).** La source **Tendances** du Top 10, la recette Tendances de la semaine, le calendrier et les prochains épisodes (`GET /Jellyflix/Calendar`, `GET /Jellyflix/NextEpisodes`) ainsi que la recherche des épisodes à venir/manquants (`GET /Jellyflix/Upcoming/{seriesId}`) interrogent l'API TMDb (`api.themoviedb.org`) depuis votre serveur Jellyflix, jamais depuis le navigateur des visiteurs. Elles utilisent la **clé API TMDb** fournie par l'administrateur (`TmdbApiKey`), conservée côté serveur, jamais renvoyée par `/Jellyflix/Config`, jamais journalisée et jamais envoyée aux navigateurs. TMDb voit l'IP du serveur et la clé API, pas l'IP des visiteurs ; la correspondance avec votre bibliothèque et la visibilité par utilisateur se font côté serveur/client avec le jeton Jellyfin de l'utilisateur. Sans clé configurée, ou si TMDb est injoignable, le Top 10 se rabat sur les titres locaux les plus lus et aucun épisode à venir distant n'est ajouté. Les résultats des tendances (tendances du jour/de la semaine et films/séries populaires) sont mis en cache environ 1 heure ; les recherches d'épisodes à venir/manquants sont mises en cache jusqu'à 6 heures (avec un délai de nouvelle tentative plus court après un échec).

  *This product uses the TMDb API but is not endorsed or certified by TMDb.*
  *(Ce produit utilise l'API TMDb mais n'est ni approuvé ni certifié par TMDb.)*
  ![TMDb](assets/tmdb-logo.svg)
- **Vérification des mises à jour du plugin (clic administrateur uniquement).** Quand un administrateur clique sur **Check for updates** ou **Install update** dans les réglages Jellyflix, le serveur du plugin contacte GitHub (`api.github.com`, puis télécharge depuis `github.com` / le stockage des releases GitHub) pour lire les métadonnées de version, `build-info.json` et le ZIP du plugin choisi. Cela transmet l'IP du serveur à GitHub, pas celle des visiteurs ; aucun jeton GitHub ni secret Jellyfin n'est envoyé. Rien n'est vérifié ni téléchargé automatiquement. La sauvegarde du plugin installé reste sur le serveur dans `<DataPath>/jellyflix/backups/`. `UpdateChannel` reste côté serveur et n'est pas inclus dans `/Jellyflix/Config`.
- **Le mur d'affiches est optionnel et réservé à la page de connexion publique.** Il est désactivé par défaut (`Arrière-plan : Jellyfin par défaut`). Quand l'administrateur choisit **Mur d'affiches** et sélectionne une ou plusieurs bibliothèques dans `PosterWallLibraryIds`, `GET /Jellyflix/LoginBackdrops` renvoie des identifiants aléatoires de films et séries (notes supérieures à 13 exclues) de ces bibliothèques uniquement ; sans bibliothèque sélectionnée, aucune affiche n'est affichée. Le mur n'est utilisé que sur la page de connexion pour les visiteurs non connectés ; il n'est jamais servi aux sessions connectées en remplacement d'une bibliothèque. Laissez-le désactivé pour ne pas exposer publiquement d'identifiants d'affiches de votre bibliothèque.
- **Liste des comptes masquée par défaut.** La page de connexion demande toujours identifiant et mot de passe, sauf si **Afficher les tuiles de comptes** est activé.
- **Points d'accès anonymes** limités à ce dont une page déconnectée ou une application TV a besoin : `GET /Jellyflix/CalendarPoster/{file}` (uniquement les affiches des titres du calendrier), `GET /Jellyflix/Config` (réglages d'affichage uniquement - jamais la clé API TMDb ni aucun autre secret), `/Jellyflix/jellyflix.css`, `/Jellyflix/jellyflix.js`, `/Jellyflix/tv.css`, `/Jellyflix/fonts/InterVariable.woff2`, `/Jellyflix/BrandLogo` (logo configuré uniquement) et `/Jellyflix/LoginBackdrops` (vide sauf si le mur d'affiches est activé).
- **Images de fond des TV** (`TvArt`, activé par défaut) : une requête de feuille de style ne porte aucun compte ; `/Jellyflix/tv.css` ne liste donc les identifiants des titres (films, séries et collections visibles par ces utilisateurs) que pour les adresses IP depuis lesquelles un utilisateur s'est connecté au cours des 30 derniers jours ; les autres ne reçoivent que le style. Une personne sur le même réseau qu'un utilisateur peut donc lire cette liste. Les adresses et identifiants d'utilisateurs sont conservés dans `DataPath/jellyflix/addresses.json` sur le serveur, et supprimés quand l'option est désactivée.
- **Points d'accès authentifiés** : `GET /Jellyflix/Top10`, `GET /Jellyflix/Upcoming/{seriesId}`, `GET /Jellyflix/Calendar` et `GET /Jellyflix/NextEpisodes` exigent un utilisateur connecté ; le navigateur charge ensuite les éléments correspondants avec le jeton Jellyfin de cet utilisateur, donc les permissions Jellyfin s'appliquent. `GET`/`POST /Jellyflix/Me` exige un utilisateur connecté et ne lit/modifie que le choix de version audio de cet utilisateur. `GET /Jellyflix/Update/Check` et `POST /Jellyflix/Update/Install` exigent en plus un administrateur Jellyfin.
- **Limite de qualité après buffering** : stockée uniquement dans le `localStorage` du navigateur (`jellyflix-buffer-limit-v1`) avec l'identifiant utilisateur, le débit cible, le débit précédent, le type de réseau (local ou distant) et une expiration de 2 heures ; aucune donnée personnelle ni jeton. Pendant ce temps, le réglage de qualité enregistré par Jellyfin dans ce navigateur contient le débit limité ; il repasse en automatique quand la limite est levée ou expire.
- **Données par utilisateur** : le choix de version audio est stocké dans `DataPath/jellyflix/users.json` sur le serveur (pas dans le navigateur, pas dans un fichier partagé) et les caches sont isolés par utilisateur. Aucun mot de passe ni jeton n'y est stocké.
- **Photos de profil** : avec **Masquer le bouton de photo de profil**, le serveur refuse les envois/suppressions d'image des non-administrateurs même si le bouton était contourné.
- **Journaux** : le plugin ne journalise ni jeton, ni mot de passe, ni clé API TMDb.
- **Autres plugins/services** : Jellyfin lui-même, les fournisseurs de métadonnées TMDb, Jellyfin Enhanced/Seerr, Custom Tabs, YouTube ou votre reverse proxy peuvent faire leurs propres requêtes selon leurs propres politiques. Seul le comportement de Jellyflix est décrit ici.

Signalement de sécurité : voir [SECURITY.md](SECURITY.md).

## Désinstallation

Tableau de bord > Plugins > Jellyflix > Désinstaller, puis redémarrez Jellyfin et rechargez la page. Pour désactiver l'habillage sans désinstaller, décochez **Activer l'habillage** dans l'onglet Avancé. Si vous avez ajouté la ligne d'importation TV au CSS personnalisé (Samsung Tizen), supprimez-la aussi. Les préférences utilisateur se trouvent dans `DataPath/jellyflix/users.json` ; supprimez ce dossier pour les effacer complètement.

## Fonctionnement

- Un middleware ajoute une balise `<link>` et une balise `<script>` au `index.html` du client web au moment où il est servi. Le fichier sur disque n'est pas modifié.
- `GET /Jellyflix/jellyflix.css` et `GET /Jellyflix/jellyflix.js` servent les ressources intégrées ; leurs URL portent un condensé de contenu, donc les mises à jour invalident le cache du navigateur.
- Le script ne fait qu'ajouter des classes et quelques éléments. Il ne modifie jamais le code du client web, et les changements du DOM sont protégés : une évolution inattendue du client web fait retomber sur l'apparence d'origine au lieu de casser la page.
- `GET`/`POST /Jellyflix/Me` (connecté) lit et enregistre la version audio de l'utilisateur dans `DataPath/jellyflix/users.json` (migration automatique depuis l'ancien emplacement). Un mince proxy devant le gestionnaire de sources multimédias de Jellyfin ne change que la piste audio par défaut (et le sous-titre correspondant) ; en cas d'échec, le choix de Jellyfin reste.
- `GET /Jellyflix/Welcome` renvoie le guide de bienvenue et `POST /Jellyflix/Welcome/Seen` retient que l'utilisateur l'a fermé, dans `DataPath/jellyflix/welcome.json`. Les deux exigent d'être connecté : les pages ne font jamais partie des réglages publics.
- `GET /Jellyflix/Config` renvoie les réglages d'affichage au client web (sans secret). `GET /Jellyflix/BrandLogo` ne relaie que le logo configuré. `GET /Jellyflix/LoginBackdrops` sert la liste du mur d'affiches optionnel. `GET /Jellyflix/Top10` renvoie les identifiants de la bibliothèque tendance TMDb aux utilisateurs connectés. `GET /Jellyflix/Upcoming/{seriesId}` renvoie les épisodes à venir et manquants déjà diffusés (épisodes virtuels Jellyfin, ou TMDb quand `TmdbApiKey` est configurée) aux utilisateurs connectés. `GET /Jellyflix/Calendar` renvoie les événements du calendrier pour une fenêtre de dates (`filter=following|trending|all`, bibliothèque facultative) et `GET /Jellyflix/NextEpisodes` renvoie le prochain épisode à venir pour jusqu'à 30 identifiants de séries. `GET /Jellyflix/Update/Check` et `POST /Jellyflix/Update/Install` sont réservés aux administrateurs pour les canaux de mise à jour `latest` / `dev`.
- `GET /Jellyflix/tv.css` est la même feuille de style réécrite pour la mise en page TV, sans les parties qui nécessitent le script. Elle est destinée aux applications TV qui embarquent leur propre client web (Samsung Tizen). Les applications TV qui chargent le client web depuis votre serveur (LG webOS) reçoivent directement le script et le CSS injectés.
- Les compilations sont déterministes et la chaîne d'outils est figée (`global.json`, `package-lock.json`/`npm ci`) pour que le résultat local corresponde à celui de la CI.

## Compilation et tests

Prérequis : **Kit SDK .NET 10.0.x** (figé par `global.json`), **Node.js 24** et npm, **Python 3** pour les tests du manifeste, **Docker** pour les tests visuels (ils démarrent un conteneur Jellyfin 12.4 jetable), et **ffmpeg** pour générer les médias de test visuels en local (la préparation visuelle utilise aussi le ffmpeg intégré à Jellyfin).

```bash
# Point d'entrée de compilation unifié (build release, vérifications de version, tests)
./scripts/build.sh

# Compilation .NET et tests unitaires
dotnet build Jellyfin.Plugin.Jellyflix.slnx -c Release
dotnet test tests/Jellyfin.Plugin.Jellyflix.Tests -c Release

# Vérifications et tests JavaScript (npm ci installe les outils épinglés)
npm ci
node --check src/Jellyfin.Plugin.Jellyflix/Web/jellyflix.js
npm run test:web                 # node --test tests/js/*.test.mjs
npm run lint
npm test                         # tests unitaires JS + tests du manifeste

# Tests du script de manifeste seuls (Python)
python3 -m unittest discover -s tests -p "test_*.py"

# Tests visuels (Docker + Playwright ; comparaison avec tests/visual/baseline)
cd tests/visual
npm ci
npm test
```

Préparation des tests visuels, mise à jour des références et dépannage : [tests/visual/README.md](tests/visual/README.md).

Versions : poussez un tag `vX.Y.Z.W` sur un commit accessible depuis `main`. Le workflow `Release` construit le ZIP (assembly plus `LICENSE`, `THIRD_PARTY_NOTICES.txt` et `Inter-LICENSE.txt`), vérifie les métadonnées de build et l'immuabilité du manifeste, publie la version GitHub (dans l'environnement `release` avec approbation optionnelle) et met à jour `manifest.json` sur la branche `manifest`. Les règles de contribution, de branches et de publication sont dans [CONTRIBUTING.md](CONTRIBUTING.md) ; les notes de version sont dans [CHANGELOG.md](CHANGELOG.md).

## Crédits et mentions tierces

- **StreamFlix for Jellyfin** (https://github.com/streamflix-dev/jellyfin-streamflix), GPLv3 : une partie du langage visuel et des modules en est adaptée. Jellyflix lui-même est distribué sous GPL-3.0 (voir [LICENSE](LICENSE)).
- **Police Inter** par The Inter Project Authors, licence SIL Open Font License 1.1 : intégrée au plugin (`src/Jellyfin.Plugin.Jellyflix/Web/fonts/InterVariable.woff2`) ; la licence se trouve dans [src/Jellyfin.Plugin.Jellyflix/Web/fonts/Inter-LICENSE.txt](src/Jellyfin.Plugin.Jellyflix/Web/fonts/Inter-LICENSE.txt) et dans le ZIP de version sous le nom `Inter-LICENSE.txt` (https://github.com/rsms/inter).
- **Jellyfin** (https://jellyfin.org), GPL-2.0 : ceci est un plugin pour le serveur multimédia Jellyfin, non affilié à ni approuvé par le projet Jellyfin.
- **The Movie Database (TMDb)** (https://www.themoviedb.org) : le Top 10 Tendances utilise l'API TMDb ; le logo TMDb se trouve dans `assets/tmdb-logo.svg` (et `assets/tmdb-logo.png`).

  *This product uses the TMDb API but is not endorsed or certified by TMDb.*
  *(Ce produit utilise l'API TMDb mais n'est ni approuvé ni certifié par TMDb.)*
- **YouTube** : bandes-annonces intégrées optionnelles depuis `youtube-nocookie.com`, désactivées par défaut.
- Les mentions tierces complètes sont dans [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt), inclus dans chaque ZIP de version avec `LICENSE` et `Inter-LICENSE.txt`.

## Licence

GPL-3.0. Non affilié à Netflix, Inc., à The Movie Database (TMDb) ni au projet Jellyfin.
