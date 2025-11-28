# Vecteurs et mots — Vecteurs de mots pour l’enseignement des maths et de l’IA

Sur githb : https://github.com/Fanny1203/OperationsVecteursEtMots 

Une application web (HTML/JS/CSS) pour manipuler des « embeddings » de mots et s’en servir comme exemple concret d’espace vectoriel. Elle se lance localement en ouvrant `index.html` dans un navigateur moderne, sans dépendance ni build.

## Objectifs pédagogiques
- Mathématiques
  - Donner un exemple tangible d’espace vectoriel: chaque mot est un vecteur de R^d.
  - Consolider les intuitions sur le produit scalaire (similarité, angle) et le déterminant (volume via matrice de Gram pour 3 mots).
- IA
  - Introduire la notion d’« embedding » (projection de symboles en vecteurs réels), concept clé dans les modèles de langue (LLM).
  - Montrer comment des calculs simples (dot, cosinus, PCA) révèlent des structures sémantiques.

## Fonctionnalités
- Chargement de modèles
  - Liste déroulante avec des modèles fournis (`data/…`) et bouton « Charger ».
  - Affichage du nombre de mots et de la dimension.
  - Un "vrai" modèle en anglais et un "vrai" modèle en français + des exemples simplifiés (animaux, métiers) en 3D
- Produit scalaire (onglet « Produit scalaire »)
  - Calcul du dot product, du cosinus et de l’angle entre deux mots.
  - Visualisation des premières composantes des vecteurs.
- Déterminant (onglet « Déterminant »)
  - Calcul du déterminant de la matrice de Gram de 3 vecteurs (volume du parallélépipède).
- Informations (onglet « Informations »)
  - Liste de tous les mots du vocabulaire (téléchargement du JSON courant possible).
  - Visualisation 3D des vecteurs:
    - Si la dimension du modèle est 3: affichage automatique des points en 3D; case à cocher « Afficher les axes » quand des `axes` sont fournis dans le JSON (libellés X/Y/Z personnalisés).
    - Si la dimension > 3: projection PCA en 3D (bouton « Projeter (PCA) », N max configurable, par défaut 1000). Rendu interactif (rotation, zoom, survol).
- Jeu (onglet « Jeu »)
  - Un mot mystère est tiré au sort (parmi des mots en minuscules). On peut tester des produits scalaires avec un mot d’essai, deviner le mot, et afficher l’historique.

## Prise en main
1. Ouvrir `index.html` dans un navigateur récent (Chrome/Edge/Firefox/Safari).
2. Dans « Charger les modèles de mots », choisir un modèle puis cliquer « Charger ».
3. Utiliser les onglets en haut pour naviguer entre les vues.
4. Visualisation 3D:
   - Glisser pour faire tourner, molette pour zoomer, survol pour afficher le mot.
   - Si `dim = 3` et que le JSON contient `axes`, cocher « Afficher les axes » pour voir les axes et leurs libellés.

## Jeux de données fournis (exemples)
- `data/embeddings-5k.json` — anglais (~5k mots) provient de https://nlp.stanford.edu/projects/glove/
- `data/embeddings-fr-5k.json` — français (~5k mots), provient de https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.fr.300.vec.gz 
- `data/embeddings-animaux.json` — dim = 3, inclut `axes` pour illustrer des dimensions interprétables
- `data/embeddings-metiers.json` — dim = 3, inclut `axes` pour illustrer des dimensions interprétables

Ces fichiers sont destinés à l’exploration et aux démonstrations en classe.

## Format JSON attendu
Schéma minimal:

```
{
  "dim": 300,
  "vocab": [
    { "word": "roi", "vector": [/* dim valeurs */] },
    { "word": "reine", "vector": [/* dim valeurs */] }
  ]
}
```

Optionnel (uniquement pour `dim = 3`):

```
{
  "dim": 3,
  "axes": ["axe_x", "axe_y", "axe_z"],
  "vocab": [ { "word": "…", "vector": [x, y, z] } ]
}
```

Contraintes:
- `vector.length` doit être exactement égal à `dim` pour chaque mot.
- Les mots sont mis en minuscules à l’ingestion.

## Organisation du code
- `index.html` — structure de la page et script de boot.
- `assets/style.css` — styles (UI simple, responsive).
- `assets/app.js` — logique principale: chargement, calculs (dot, cosinus, Gram/déterminant), jeu, infos, PCA + rendu 3D canvas.
- `data/` — jeux de données JSON d’exemple.
- `scripts/` — utilitaires pour préparer des embeddings (ex: conversion/échantillonnage).

## Limites et pistes
- PCA en JS (covariance + itération de puissance) suffisante pour quelques milliers de mots et d ≤ ~300. Pour plus grand, prévoir sous-échantillonnage.
- t‑SNE/UMAP non inclus (coût/complexité) mais ajoutables plus tard via web workers/libs.

## Codé avec IA
Codé avec l'aide de windsurf (différents LLM) et codex d'open AI.

Bon cours et bonne exploration !
