<img src="assets/icon.svg" alt="" width="96" height="96">

# Jellyflix

[English](README.md) | **Français**

**Un habillage façon Netflix pour Jellyfin, sous forme de plugin serveur.** Installez-le une fois sur le serveur : les navigateurs et les applications qui chargent le client web depuis celui-ci prennent le nouveau look, sur ordinateur, téléphone et télévision. Rien à installer sur les appareils. Désactivez-le et l'interface d'origine revient au prochain chargement de page.

**[Installation](#installation)** · **[Télévisions](#applications-tv-samsung-tizen)** · **[Réglages](#réglages)** · **[Confidentialité](#confidentialité)** · **[Nouveautés (en anglais)](CHANGELOG.md)**

Nécessite **Jellyfin 12.4 ou plus récent**. Non affilié à Netflix, Inc., à The Movie Database (TMDb) ni au projet Jellyfin.

![Accueil](assets/screens/home.webp)

| Aperçu au survol | Top 10 |
|---|---|
| ![Aperçu au survol](assets/screens/preview.webp) | ![Top 10](assets/screens/top10.webp) |

| Page d'un film | Page d'une série |
|---|---|
| ![Page d'un film](assets/screens/details.webp) | ![Page d'une série](assets/screens/episodes.webp) |

| Bibliothèque | Ma liste |
|---|---|
| ![Bibliothèque](assets/screens/library.webp) | ![Ma liste](assets/screens/mylist.webp) |

| Lecteur | Connexion |
|---|---|
| ![Lecteur](assets/screens/player.webp) | ![Connexion](assets/screens/login.webp) |

| TV (LG, navigateurs TV) | TV (application Samsung) |
|---|---|
| ![Interface TV](assets/screens/tv.webp) | ![Application Samsung](assets/screens/tv-samsung.webp) |

| Téléphone |
|---|
| ![Téléphone : accueil, page d'un film et bibliothèque](assets/screens/phone.webp) |

| Réglages |
|---|
| ![Réglages](assets/screens/settings.webp) |

## Nouveautés de la 1.5

- **TV Samsung :** tous les écrans sont redessinés, avec une image de fond sur les pages de titres. Les utilisateurs n'ont rien à régler sur leur TV.
- **Continuer à regarder** affiche aussi l'épisode suivant de chaque série commencée.
- **Flèche Retour :** ramène à la page précédente, là où vous l'aviez laissée.
- **Lecteur :** l'heure de fin est à côté du volume, et il n'y a plus qu'un seul écran de pause quand Jellyfin Enhanced est installé.
- **Téléphones :** nombreuses corrections dans la recherche, Ma liste, les pages Seerr, les pages de titres et le lecteur.

Le reste est dans la [liste des changements](CHANGELOG.md) (en anglais).

## Fonctionnalités

### Accueil
- **Bandeau** avec le logo du titre, Lecture, Plus d'infos et Ma liste. Les bandes-annonces muettes sont en option. Il s'arrête tant que la souris ou le focus clavier est dessus.
- **Rangées :** Continuer à regarder, Mes demandes, Nouveaux films, Nouvelles séries, Top 10, À venir cette semaine, Ma liste, Parce que vous avez regardé, Parce que vous avez aimé, Nouveaux épisodes, une rangée de saison (Noël, Halloween...), une sélection manuelle et les genres. Chacune peut être masquée ou déplacée.
- **Rangées en plus,** désactivées par défaut : 4K et HDR, Dolby Vision, Pépites cachées, Court et sympa, Séries qui reviennent, Nouveautés du mois, Acclamé par la critique, Tendances de la semaine.
- **Top 10** d'après les tendances TMDb présentes dans votre bibliothèque, ou les titres les plus lus de votre serveur. Les tendances demandent une clé API TMDb.
- **Aperçu au survol** sur ordinateur : image, note, durée, heure de fin et qualité, avec les boutons Lecture, Ma liste, vu et retirer.

### Films et séries
- Logo du titre sur l'image de fond, badges de qualité (4K, HDR, Dolby Vision, Atmos...), heure de fin, et choix de la version quand un titre a plusieurs fichiers.
- Liste d'épisodes repensée avec cases « vu ». Les images et résumés des épisodes non vus peuvent être floutés.
- **Épisodes à venir et manquants** affichés avec leur date de diffusion. Avec Jellyfin Enhanced et Seerr, un bouton **Demander** demande la saison manquante.
- **Ma liste est la liste des Favoris de Jellyfin :** elle vous suit dans toutes les applications Jellyfin.

### Lecteur
- Un seul menu pour la qualité, l'audio et les sous-titres, avec une ligne par résolution.
- **À suivre** en plein écran, bouton Passer, et écran de pause avec le logo, le résumé et l'heure de fin.
- **Connexion instable :** après des blocages répétés en qualité automatique, le lecteur baisse le débit et propose de le rétablir. Il ne remplace jamais une qualité choisie à la main.
- **« Êtes-vous toujours là ? »** après 3 épisodes sans interaction, réglable ou désactivable.

### Pour chaque utilisateur
- **Version audio :** français québécois (VFQ), français de France (VFF) ou version originale, choisie une fois et appliquée sur tous les appareils. Le serveur peut définir une version par défaut.
- **Calendrier** de la semaine : épisodes de toutes les séries de la bibliothèque, ce que Radarr et Sonarr attendent, et les demandes Seerr (par Jellyfin Enhanced). Sans Radarr ni Sonarr, les sorties TMDb prennent leur place et demandent une clé API.
- **Pouces en l'air et en bas,** historique de visionnage, et **Affiner mes recommandations** pour choisir des titres aimés.
- **Guide de bienvenue :** des pages que vous écrivez vous-même, affichées une fois à chaque utilisateur. Désactivé par défaut.

### Téléphones et télévisions
- **Téléphones :** barre d'onglets en bas, retour par glissement, bouton Lecture pleine largeur et pages de titres empilées.
- **Télévisions :** un menu et des rangées faits pour la télécommande. Ce qui s'affiche dépend de l'application de la TV :

| Appareil | Ce que vous obtenez |
|---|---|
| LG (application webOS), navigateurs TV | L'interface TV complète de Jellyflix, automatiquement |
| Samsung (application Tizen) | Le look de Jellyflix, avec [une ligne de CSS personnalisé](#applications-tv-samsung-tizen) |
| Android TV, Google TV, Fire TV, Apple TV, Roku | Rien : ces applications dessinent leur propre interface |

### Pour l'administrateur
- Votre nom, votre logo et votre couleur d'accent, et un mur d'affiches en option sur la page de connexion.
- Page de réglages dans le tableau de bord, appliquée au prochain chargement de page, avec les mises à jour au même endroit.
- En option : empêcher les utilisateurs de changer leur photo de profil.
- Aucune analyse ni aucun suivi. Voir [Confidentialité](#confidentialité).

### Avec d'autres plugins
- **Jellyfin Enhanced (Seerr) :** la page Recommandations et ses pages studio, réseau et genre s'intègrent à l'habillage et se chargent en arrière-plan.
- **Custom Tabs :** ses onglets sont dans le menu Jellyflix.
- Un conflit ? [Signalez-le](https://github.com/Sloodmx/jellyfin-plugin-jellyflix/issues) avec la liste de vos plugins.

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

Rien n'est téléchargé ni installé automatiquement. Le canal `dev` pointe vers la pré-version glissante `dev-latest` construite depuis la branche `dev` (affichée `v1.5.0.0-dev`, alors qu'une version stable est `v1.5.0.0` ; la page des plugins de Jellyfin ne montre que le numéro. Le plugin compare l'empreinte de la DLL). Avant de remplacer les fichiers, le plugin enregistre une sauvegarde ZIP du dossier actuel dans `<DataPath>/jellyflix/backups/`. Le dossier du plugin doit être accessible en écriture par Jellyfin ; en Docker, corrigez éventuellement les droits si le bouton signale une erreur d'écriture.

## Applications TV (Samsung Tizen)

L'application Samsung Tizen embarque sa propre copie du client web ; le script du plugin ne peut donc pas y être injecté. Elle applique en revanche le CSS personnalisé de Jellyfin, et le plugin fournit pour ce cas une version 100 % CSS de l'habillage. (L'**application LG webOS charge le client web depuis votre serveur** : elle reçoit donc le script automatiquement et n'a **pas** besoin de cette importation. C'est aussi vrai pour toute application ou navigateur TV qui charge le client web de votre serveur.)

1. Tableau de bord > Branding (Général sur les anciennes versions) > **CSS personnalisé**, ajoutez cette ligne (utilisez l'adresse par laquelle la TV accède au serveur) :
   ```css
   @import url("https://votre-serveur.example/Jellyflix/tv.css");
   ```
2. Enregistrez et redémarrez l'application sur la TV.

N'utilisez cette importation que pour les applications TV qui **ne peuvent pas charger le client web depuis votre serveur** et ne reçoivent donc pas le script injecté. La feuille de style est limitée à la mise en page TV : les navigateurs ne sont pas affectés. Elle restyle les couleurs, polices, cartes, pages de détails et le lecteur ; les parties construites par le script (bandeau, rangées streaming, Top 10, aperçu au survol) nécessitent le script. Elle fonctionne aussi quand **Activer l'habillage** est décoché.

Les images de fond des pages de détails s'affichent d'elles-mêmes, sans rien régler sur la TV, dès qu'un utilisateur s'est connecté depuis la même adresse IP au cours des 30 derniers jours. Après la toute première connexion, ou si l'adresse IP change, fermez puis rouvrez l'application. Un titre ajouté pendant que l'application est ouverte reçoit son image au prochain lancement. Derrière un reverse proxy, réglez d'abord les **proxys connus** de Jellyfin : sinon tous les visiteurs semblent avoir la même adresse et recevraient les images. **Title art in TV apps**, dans l'onglet TV, les désactive (voir [Confidentialité](#confidentialité)).

Pour mettre votre propre logo en haut à gauche de la TV, remplissez **TV logo URL** dans le même onglet. Les autres réglages TV s'y trouvent aussi, avec la ligne d'importation prête à copier.

## Réglages

Tableau de bord > Plugins > Jellyflix. La page est découpée en onglets (Marque, Accueil, Rangées, Détails, Lecteur, Connexion, Guide, TV, Avancé). Les modifications s'appliquent au prochain chargement de page (F5), sans redémarrage.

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
| Liste des rangées | toutes activées | Cochez/décochez chaque rangée et réglez l'ordre avec les flèches : Continuer à regarder (`RowContinue`), Mes demandes (`RowRequests`), Nouveaux films / Nouvelles séries (`RowLatest`), Top 10, Rangée saisonnière, Ma liste, Parce que vous avez regardé, Parce que vous avez aimé, Nouveaux épisodes, La sélection (`RowFeatured`), À venir cette semaine (`RowComing`), Rangées par genre. Désactiver Continuer à regarder masque la rangée sans toucher aux données de reprise Jellyfin. Mes demandes montre à chaque utilisateur ses propres demandes Seerr, leur avancement et le temps restant. Il faut Jellyfin Enhanced relié à Seerr, et la rangée n'apparaît que s'il y a quelque chose à montrer. |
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
| **TV** | | |
| URL du logo TV (`TvLogoUrl`) | vide | Image optionnelle (https://... ou /chemin) affichée en haut à gauche sur les TV, carrée ou large. Vide = logo de la marque, ou celui de Jellyfin s'il n'y en a pas. |
| Affiche de la série pour les nouveaux épisodes (`TvSeriesPosters`) | activé | Dans les rangées d'ajouts récents, un nouvel épisode seul montre l'affiche de sa série au lieu de sa propre image. |
| Rangées Jellyflix sur les TV Samsung (`TvRows`) | activé | Ajoute à l'accueil de l'application Samsung les rangées activées dans l'onglet Rangées, dans le même ordre : Top 10, fêtes, Ma liste, Parce que vous avez regardé, Parce que vous avez aimé, nouveaux épisodes, La sélection, À venir cette semaine et genres. Chaque utilisateur ne voit que les titres auxquels il a accès. Demande la ligne d'import dans le CSS personnalisé, et la section des ajouts récents sur l'accueil de l'utilisateur (présente par défaut). Les recettes de rangées restent sur ordinateur et téléphone. |
| Épisodes à venir sur les TV Samsung (`TvUpcoming`) | activé | Affiche dans la page de saison de l'application Samsung les épisodes pas encore diffusés, avec leur date. Les dates viennent de Jellyfin, et de TMDb quand une clé API est réglée. |
| Demandes sur les TV, expérimental (`TvRequests`) | **désactivé** | Ajoute une section Demandes aux applications TV, avec les titres du serveur Seerr réglé dans Jellyfin Enhanced. Dans l'application Samsung, la recherche trouve aussi les titres absents de la bibliothèque. Le bouton **Demander** d'un titre (le cœur dans les applications qui dessinent leur propre interface) le demande au nom de l'utilisateur (une série avec toutes ses saisons). La page d'un titre montre son résumé, sa durée, sa note, ses genres et ses acteurs, et où en est la demande, avec le temps restant pendant un téléchargement (donné par Radarr ou Sonarr, à travers Seerr). Mes demandes liste ce que l'utilisateur a demandé, dans la section et sur l'accueil de l'application Samsung. Les utilisateurs avec une limite d'âge ne la voient pas. Après une mise à jour du plugin, fermez complètement l'application Samsung et rouvrez-la pour avoir les nouveautés. Le serveur télécharge les affiches, les images de fond et les photos depuis TMDb (`image.tmdb.org`). |
| Langues de la liste Tendances (`TvTrendingLanguages`) | toutes | Langues d'origine des titres de la liste Tendances de la section Demandes. Aucune case cochée affiche toutes les langues. Les autres listes et la recherche ne sont pas filtrées. |
| Images de fond des applications TV (`TvArt`) | activé | Pour les TV qui utilisent la ligne d'importation `tv.css` : image de fond sur les pages de détails. Envoyées seulement aux adresses IP depuis lesquelles un utilisateur s'est connecté - voir [Confidentialité](#confidentialité). |
| **Avancé** | | |
| Activer l'habillage | activé | Désactivez pour retrouver le client web d'origine sans désinstaller. |
| Recherche dans l'en-tête | activé | Icône de recherche dans la barre du haut ouvrant un champ de recherche. |
| Canal de mise à jour (`UpdateChannel`) | `latest` | `latest` : versions stables GitHub. `dev` : build glissante de la branche `dev` (`dev-latest`). Utilisé uniquement par les boutons **Check for updates** / **Install update** situés dessous ; aucune mise à jour automatique. |

**Clé API TMDb (`TmdbApiKey`) :** clé API TMDb v3 optionnelle, utilisée **côté serveur** pour la source Tendances du Top 10, la recette Tendances de la semaine, le calendrier et les prochains épisodes, et pour récupérer les épisodes à venir ou manquants d'une série quand Jellyfin n'a pas d'épisodes virtuels. Elle sert aussi à trouver la description des cartes Seerr qui n'en ont pas. Elle reste sur le serveur, n'est jamais envoyée aux navigateurs ni incluse dans `/Jellyflix/Config`. Nécessaire pour le Top 10 Tendances et les recherches directes TMDb ; sans elle (ou si la clé est refusée), la rangée se rabat sur les titres locaux les plus lus et la liste d'épisodes, le calendrier et les badges prochain épisode montrent seulement ce que Jellyfin connaît déjà.

## Confidentialité

Jellyflix n'utilise **aucune analyse, télémétrie, publicité ni suivi**, et ne pose aucun cookie lui-même. Les points ci-dessous listent chaque requête réseau et point d'accès public ajoutés par le plugin.

- **Les bandes-annonces sont désactivées par défaut et optionnelles.** Si un administrateur active **Lire les bandes-annonces dans le bandeau** (`HeroTrailers`, onglet Accueil), les navigateurs d'ordinateur chargent une iframe YouTube muette depuis `https://www.youtube-nocookie.com/embed/...`. Cette requête connecte le navigateur du visiteur à YouTube/Google, qui reçoit au minimum **l'adresse IP du visiteur** et le **domaine/origine de votre serveur Jellyfin** (`Referer`/`Origin` HTTP), ainsi que les données de requête habituelles comme le user-agent. Selon la politique de YouTube, des cookies ou le stockage local peuvent aussi être utilisés. Les bandes-annonces ne se chargent jamais sur téléphone ni dans la mise en page TV, et sont ignorées si le visiteur préfère les animations réduites. Laissez l'option désactivée si vous ne voulez aucune requête vers YouTube. Les conditions et la politique de confidentialité de YouTube/Google s'appliquent à cette requête.
- **Proxy du logo (côté serveur).** Quand `BrandLogoUrl` ou `TvLogoUrl` est une adresse `http(s)` absolue, le navigateur ne la charge pas directement : le serveur du plugin récupère uniquement cette URL configurée (`GET /Jellyflix/BrandLogo` ou `GET /Jellyflix/TvLogo`), vérifie que c'est une image de 5 Mo maximum, la met en cache et la sert. Ce n'est **pas un proxy ouvert** et il ne récupère aucune autre URL. C'est le serveur du plugin qui fait la requête sortante : l'hébergeur du logo voit l'IP du serveur, pas celle de chaque visiteur.
- **Tendances TMDb, calendrier et épisodes à venir/manquants (côté serveur).** La source **Tendances** du Top 10, la recette Tendances de la semaine, le calendrier et les prochains épisodes (`GET /Jellyflix/Calendar`, `GET /Jellyflix/NextEpisodes`) ainsi que la recherche des épisodes à venir/manquants (`GET /Jellyflix/Upcoming/{seriesId}`) interrogent l'API TMDb (`api.themoviedb.org`) depuis votre serveur Jellyflix, jamais depuis le navigateur des visiteurs. Elles utilisent la **clé API TMDb** fournie par l'administrateur (`TmdbApiKey`), conservée côté serveur, jamais renvoyée par `/Jellyflix/Config`, jamais journalisée et jamais envoyée aux navigateurs. TMDb voit l'IP du serveur et la clé API, pas l'IP des visiteurs ; la correspondance avec votre bibliothèque et la visibilité par utilisateur se font côté serveur/client avec le jeton Jellyfin de l'utilisateur. Sans clé configurée, ou si TMDb est injoignable, le Top 10 se rabat sur les titres locaux les plus lus et aucun épisode à venir distant n'est ajouté. Les résultats des tendances (tendances du jour/de la semaine et films/séries populaires) sont mis en cache environ 1 heure ; les recherches d'épisodes à venir/manquants sont mises en cache jusqu'à 6 heures (avec un délai de nouvelle tentative plus court après un échec).
- **Descriptions des cartes Seerr (côté serveur).** Quand un utilisateur connecté ouvre une carte Seerr (Jellyfin Enhanced) sans description et que Seerr n'en a pas non plus, votre serveur Jellyflix la demande à TMDb (`GET /Jellyflix/Overview/{type}/{id}`) avec la même clé API. TMDb reçoit le numéro du titre, pas qui l'a demandé. La réponse est gardée jusqu'à 6 heures. Sans clé, TMDb n'est pas interrogé.

  *This product uses the TMDb API but is not endorsed or certified by TMDb.*
  *(Ce produit utilise l'API TMDb mais n'est ni approuvé ni certifié par TMDb.)*
  ![TMDb](assets/tmdb-logo.svg)
- **Vérification des mises à jour du plugin (clic administrateur uniquement).** Quand un administrateur clique sur **Check for updates** ou **Install update** dans les réglages Jellyflix, le serveur du plugin contacte GitHub (`api.github.com`, puis télécharge depuis `github.com` / le stockage des releases GitHub) pour lire les métadonnées de version, `build-info.json` et le ZIP du plugin choisi. Cela transmet l'IP du serveur à GitHub, pas celle des visiteurs ; aucun jeton GitHub ni secret Jellyfin n'est envoyé. Rien n'est vérifié ni téléchargé automatiquement. La sauvegarde du plugin installé reste sur le serveur dans `<DataPath>/jellyflix/backups/`. `UpdateChannel` reste côté serveur et n'est pas inclus dans `/Jellyflix/Config`.
- **Le mur d'affiches est optionnel et réservé à la page de connexion publique.** Il est désactivé par défaut (`Arrière-plan : Jellyfin par défaut`). Quand l'administrateur choisit **Mur d'affiches** et sélectionne une ou plusieurs bibliothèques dans `PosterWallLibraryIds`, `GET /Jellyflix/LoginBackdrops` renvoie des identifiants aléatoires de films et séries (notes supérieures à 13 exclues) de ces bibliothèques uniquement ; sans bibliothèque sélectionnée, aucune affiche n'est affichée. Le mur n'est utilisé que sur la page de connexion pour les visiteurs non connectés ; il n'est jamais servi aux sessions connectées en remplacement d'une bibliothèque. Laissez-le désactivé pour ne pas exposer publiquement d'identifiants d'affiches de votre bibliothèque.
- **Liste des comptes masquée par défaut.** La page de connexion demande toujours identifiant et mot de passe, sauf si **Afficher les tuiles de comptes** est activé.
- **Points d'accès anonymes** limités à ce dont une page déconnectée ou une application TV a besoin : `GET /Jellyflix/CalendarPoster/{file}` (uniquement les affiches des titres du calendrier), `GET /Jellyflix/Config` (réglages d'affichage uniquement - jamais la clé API TMDb ni aucun autre secret), `/Jellyflix/jellyflix.css`, `/Jellyflix/jellyflix.js`, `/Jellyflix/tv.css`, `/Jellyflix/fonts/InterVariable.woff2`, `/Jellyflix/BrandLogo` et `/Jellyflix/TvLogo` (logos configurés uniquement) et `/Jellyflix/LoginBackdrops` (vide sauf si le mur d'affiches est activé).
- **Images de fond des TV** (`TvArt`, activé par défaut) : une requête de feuille de style ne porte aucun compte ; `/Jellyflix/tv.css` ne liste donc les identifiants des titres (films, séries et collections visibles par ces utilisateurs) que pour les adresses IP depuis lesquelles un utilisateur s'est connecté au cours des 30 derniers jours ; les autres ne reçoivent que le style. Une TV peut joindre le serveur par son adresse locale pour l'application et par son adresse publique pour la feuille de style. Quand l'application Samsung demande le CSS personnalisé, le serveur ajoute donc un code signé à l'adresse de `tv.css` dans sa réponse ; le CSS que vous avez enregistré ne change pas. Ce code représente l'adresse d'où la TV a fait sa demande, sans la montrer, reste valable 7 à 14 jours et ne donne rien si aucun utilisateur ne s'est connecté depuis cette adresse. Une personne sur le même réseau qu'un utilisateur, ou qui obtient ce code, peut donc lire cette liste. Les adresses et identifiants d'utilisateurs sont conservés dans `DataPath/jellyflix/addresses.json` sur le serveur, et supprimés quand l'option est désactivée. La clé qui signe les codes est dans `tv.key`, dans le même dossier.
- **Points d'accès authentifiés** : `GET /Jellyflix/Top10`, `GET /Jellyflix/Upcoming/{seriesId}`, `GET /Jellyflix/Calendar`, `GET /Jellyflix/Requests`, `GET /Jellyflix/NextEpisodes` et `GET /Jellyflix/Overview/{type}/{id}` exigent un utilisateur connecté ; le navigateur charge ensuite les éléments correspondants avec le jeton Jellyfin de cet utilisateur, donc les permissions Jellyfin s'appliquent. `GET`/`POST /Jellyflix/Me` exige un utilisateur connecté et ne lit/modifie que le choix de version audio de cet utilisateur. `GET /Jellyflix/Update/Check` et `POST /Jellyflix/Update/Install` exigent en plus un administrateur Jellyfin.
- **Limite de qualité après buffering** : stockée uniquement dans le `localStorage` du navigateur (`jellyflix-buffer-limit-v1`) avec l'identifiant utilisateur, le débit cible, le débit précédent, le type de réseau (local ou distant) et une expiration de 2 heures ; aucune donnée personnelle ni jeton. Pendant ce temps, le réglage de qualité enregistré par Jellyfin dans ce navigateur contient le débit limité ; il repasse en automatique quand la limite est levée ou expire.
- **Rangée Mes demandes** : le `localStorage` du navigateur (`jellyflix-requests-` et l'identifiant utilisateur) retient seulement que la rangée était là la dernière fois, pour garder sa place pendant le chargement.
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
- `GET /Jellyflix/Config` renvoie les réglages d'affichage au client web (sans secret). `GET /Jellyflix/BrandLogo` et `GET /Jellyflix/TvLogo` ne relaient que les logos configurés. `GET /Jellyflix/LoginBackdrops` sert la liste du mur d'affiches optionnel. `GET /Jellyflix/Top10` renvoie les identifiants de la bibliothèque tendance TMDb aux utilisateurs connectés. `GET /Jellyflix/Upcoming/{seriesId}` renvoie les épisodes à venir et manquants déjà diffusés (épisodes virtuels Jellyfin, ou TMDb quand `TmdbApiKey` est configurée) aux utilisateurs connectés. `GET /Jellyflix/Calendar` renvoie les événements du calendrier pour une fenêtre de dates (`filter=following|trending|all`, bibliothèque facultative) et `GET /Jellyflix/NextEpisodes` renvoie le prochain épisode à venir pour jusqu'à 30 identifiants de séries. `GET /Jellyflix/Overview/{type}/{id}` renvoie la description TMDb d'un film, d'une série ou d'une collection aux utilisateurs connectés. `GET /Jellyflix/Update/Check` et `POST /Jellyflix/Update/Install` sont réservés aux administrateurs pour les canaux de mise à jour `latest` / `dev`.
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
