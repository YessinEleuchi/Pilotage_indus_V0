# Logique Compétences & Matrice de Polyvalence — Détergents

Mise en place d'un système complet de gestion des compétences par poste indépendamment des lignes, évaluation des opérateurs, et matrice de polyvalence visuelle.

## 1. Base de données (migration)

Nouvelles tables dédiées Détergents (pour ne pas casser les `hr_*` existantes partagées) :

- **`det_postes_competences`** *(catalogue de postes "polyvalence", indépendant des lignes)*
  - `id`, `nom` (texte, unique), `description`, `created_at`
- **`det_competences`** *(catalogue de compétences)*
  - `id`, `nom`, `description`, `created_at`
- **`det_competences_requises`** *(compétence ↔ poste, avec niveau requis)*
  - `id`, `poste_id` → `det_postes_competences`, `competence_id` → `det_competences`, `niveau_requis` (1..5)
  - unique (`poste_id`, `competence_id`)
- **`det_evaluations_competences`** *(évaluation opérateur × poste × compétence)*
  - `id`, `operateur_id` → `hr_employees`, `poste_id`, `competence_id`, `niveau_reel` (1..5), `date_evaluation`, `created_at`
  - unique (`operateur_id`, `poste_id`, `competence_id`) — on UPSERT
- **`det_polyvalence_config`** *(paramètres globaux)*
  - `id` (singleton), `seuil_competence` (int, défaut 3), `updated_at`

GRANT SELECT/INSERT/UPDATE/DELETE à `authenticated`, ALL à `service_role`. RLS activée, policy `USING (true) WITH CHECK (true)` (cohérent avec les autres tables du projet).

## 2. Nouvelles interfaces (Module Détergents uniquement)

Toutes accessibles via la sidebar Détergents, sous une nouvelle section **« Polyvalence »** :

### a) `GestionCompetencesPostes` — `/polyvalence/gestion`
- **Onglet « Postes »** : CRUD sur `det_postes_competences`.
- **Onglet « Compétences »** : CRUD sur `det_competences`.
- **Onglet « Compétences requises »** : pour chaque poste, ajouter/retirer des compétences avec le niveau requis (1..5) via un tableau éditable.

### b) `EvaluationPolyvalence` — `/polyvalence/evaluation`
- Sélection opérateur (filtré sur ouvriers de production Détergents).
- Sélection poste.
- Tableau des compétences requises du poste, avec input niveau (1..5) pré-rempli depuis la dernière évaluation.
- Bouton **Enregistrer** → UPSERT en masse + `date_evaluation = aujourd'hui`.

### c) `MatricePolyvalence` — `/polyvalence/matrice`
- Lignes : ouvriers de production Détergents.
- Colonnes : tous les postes de `det_postes_competences`.
- Cellule : moyenne `niveau_reel` (dernière évaluation par couple opérateur/poste/compétence), colorée :
  - 🟢 vert : moyenne ≥ seuil
  - 🟡 jaune : seuil-1 ≤ moyenne < seuil
  - 🔴 rouge : 0 < moyenne < seuil-1
  - ⚪ blanc : aucune évaluation
- Header avec **paramètre seuil** (édition inline → `det_polyvalence_config`).
- Boutons **Export PDF** (jsPDF + autotable) et **Export Excel** (xlsx).
- KPIs en haut : polyvalence moyenne par opérateur, nb opérateurs compétents par poste, taux de couverture global.

## 3. Calcul du niveau moyen

```ts
moyenne(operateur, poste) = AVG(niveau_reel) sur toutes les compétences évaluées
                            pour ce couple (operateur, poste)
```
Calcul à la volée côté client à partir de `det_evaluations_competences` filtrée par unité (via les opérateurs Détergents).

## 4. Routing & sidebar

- Ajouter les 3 routes dans `DetergentsRoutes` (`src/App.tsx`).
- Ajouter le groupe **Polyvalence** dans `AppSidebar.tsx` (visible uniquement quand `unite === 'detergents'`), avec les 3 sous-entrées.

## 5. Hors-périmètre (non modifié)

- Module Soufflage : aucune modification.
- Tables `hr_*` existantes : intactes (Tableau de bord, Évaluation RH, Polyvalence actuelle restent fonctionnels).
- Pas de modification des calculs TRS / NC / production.

## Détails techniques

- Pas de FK vers `auth.users`.
- Toutes les tables ont RLS + policy permissive (pattern projet existant).
- UPSERT évaluation via `.upsert({...}, { onConflict: 'operateur_id,poste_id,competence_id' })`.
- Filtre ouvriers production : `hr_employees` joint à `hr_posts` où `name ILIKE '%ouvrier de production%'` et `unite = 'detergents'`.
- Export PDF : réutiliser `pdfCommon.ts` (logo + entête JMAL).
- Export Excel : `xlsx` (déjà utilisé dans le projet pour d'autres exports).
