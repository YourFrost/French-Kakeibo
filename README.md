# Kakeibo

Application de gestion de budget inspirée du **Kakeibo** japonais. PWA mobile : installable sur l'écran d'accueil, fonctionne hors-ligne, données stockées uniquement sur l'appareil (localStorage).

## Fonctionnement
- **Le salaire démarre le mois** : tu le saisis toi-même (bouton « Salaire reçu »). Il **termine le mois en cours** et en commence un nouveau, jusqu'au salaire suivant. Plus de calendrier fixe.
- **Autres rentrées** (prime, remboursement, vente…) : ajoutables à tout moment, elles s'ajoutent au mois en cours sans le terminer.
- **Mensualités validées à chaque nouveau mois** : la liste habituelle est présentée (montants modifiables, lignes décochables, charges ponctuelles), puis **déduite d'office du mois**. Ces mensualités sont propres au mois : modifier ton modèle (Réglages) ne change que les mois à venir, jamais ceux déjà commencés.
- **Dès le début du mois**, l'accueil affiche ce qu'il te reste à dépenser **après mensualités et épargne prévue** : `salaire + autres rentrées + report − mensualités − épargne`.
- **Fin de mois** : l'épargne prévue est versée sur tes objectifs si le budget est tenu (réduite du dépassement sinon) ; le reste non dépensé peut être reporté au mois suivant ou mis en cagnotte.
- **Migration automatique** des anciennes sauvegardes (calendrier / jour de paie) vers ce fonctionnement ; une copie de l'ancien format est conservée.

## Fonctionnalités
- **Installation** : salaire + date du dernier versement, mensualités habituelles, budgets, objectifs d'épargne.
- **Saisie rapide** : bouton `+` → pavé numérique intégré → un tap sur **Besoin**, **Plaisir** ou **Imprévu** enregistre la dépense ; budget optionnel, note, date.
- **Accueil** : un chiffre (reste à dépenser avant le prochain salaire), une barre « dépensé / disponible », le calcul écrit en clair, puis budgets, rentrées, mensualités et « où va ton revenu » (mensualités, épargne, budgets, reste libre).
- **Budgets mensuels** par poste (courses, transport…) avec jauges et alertes à 80 % et en cas de dépassement.
- **Journal** par mois avec recherche, filtres (type, budget, mensualités, rentrées) et export CSV.
- **Bilan** : répartition, graphiques, comparaison avec le mois précédent, vue annuelle, les 4 questions du Kakeibo.
- **Objectifs et cagnottes** avec versements.
- **Rappel quotidien** paramétrable (bandeau + fichier calendrier `.ics`).
- **Données protégées** : stockage persistant, copie de secours (IndexedDB), sauvegarde JSON via le partage du téléphone.
- **Accessibilité (daltonisme)** : palette Okabe-Ito, motifs sur chaque catégorie, symboles ▲ / ! / ✓ ; thème clair/sombre ; animations qui respectent `prefers-reduced-motion`.

## Lancer
Aucune dépendance ni build. Servir le dossier en HTTP :

```sh
python3 -m http.server 8000   # puis ouvrir http://localhost:8000
```

Pour l'installer sur téléphone, héberger le dossier en HTTPS (GitHub Pages, Netlify…) puis « Ajouter à l'écran d'accueil ».

## Structure
`index.html` · `css/style.css` · `js/calc.js` (calculs) · `js/store.js` (stockage) · `js/charts.js` (graphiques SVG) · `js/ui.js` (feuilles modales) · `js/app.js` (vues) · `sw.js` (hors-ligne)
