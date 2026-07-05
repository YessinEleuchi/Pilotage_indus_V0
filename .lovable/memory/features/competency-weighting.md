---
name: Pondération des compétences
description: Toutes les compétences ont un coefficient 1 (Techniques et Comportementales)
type: feature
---
Chaque compétence a un champ `type: CompetencyType` ('Technique' | 'Comportementale').

Score pondéré = Σ(Note réelle × 1) / Σ(Niveau requis × 1)
- Technique : coefficient 1
- Comportementale : coefficient 1

La fonction `calculateWeightedScore()` dans `src/types/hr.ts` centralise ce calcul.
Utilisée dans : Évaluation, Polyvalence, Tableau de Bord, PDF Export.
