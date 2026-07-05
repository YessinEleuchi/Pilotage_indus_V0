# Project Memory

## Core
Thème clair pro, branding rouge JMAL (Détergents) et bleu JMAL Plast (Soufflage).
Playfair Display titres, Inter body.
Données RH en Zustand local, données Production en Supabase.
Pas de modification auth.users. RLS public pour toutes les tables (sauf profiles).
Multi-unité : colonne `unite` sur toutes les tables, filtrage côté app.

## Memories
- [Architecture multi-unité](mem://features/multi-unite) — Deux portails Détergents/Soufflage avec auth et filtrage par unite
- [Design language](mem://style/design-language) — Thème clair professionnel avec branding rouge JMAL
- [Stack technique](mem://tech/stack) — React, TS, Tailwind, Zustand, Supabase, Chart.js, Recharts
- [Persistance](mem://tech/persistence) — RH local (Zustand), Production dans Supabase
- [Cartographie](mem://features/cartographie-structure) — Processus et Postes sans sous-processus
- [Niveaux compétences](mem://features/competency-levels) — Échelle 1-5 avec définitions explicites
- [Logique compétences](mem://features/competency-logic) — Score de performance unifié
- [Pondération compétences](mem://features/competency-weighting) — Tech ×2, Comp ×1 dans le calcul du score
- [Matrice compétence](mem://features/competency-matrix) — Grille Employé × Compétence dynamique
- [Système évaluation](mem://features/evaluation-system) — Suivi historique des scores, filtres avancés
- [Export PDF](mem://features/pdf-export) — Export professionnel des évaluations
- [Moteur IA](mem://features/ai-action-engine) — Plans d'action détaillés par type
- [Dashboard migration](mem://ui/dashboard-migration) — Résumé écarts dans le tableau de bord
- [Gestion employés](mem://ui/employee-management-view) — Vue épurée sans scores
- [Accessibilité inputs](mem://ui/input-accessibility) — Champs élargis fiches de poste
- [Visualisation](mem://tech/visualization-strategy) — Radars Recharts avec scores explicites
- [Production](mem://features/production-management) — Module production exploitant données RH
- [Logique production](mem://features/production-logic) — Calcul TRS automatisé
- [Qualité NC](mem://features/quality-management) — Gestion NC avec historique et statuts
- [AMDEC](mem://features/amdec-module) — Analyse criticité IPR = F × G × D
- [Maintenance préventive](mem://features/maintenance-preventive) — Planification, calendrier partagé, liaison arrêts
- [Formations](mem://features/formations) — Planification, clôture, historique avec présence
