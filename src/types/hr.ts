export interface Process {
  id: string;
  name: string;
  description: string;
  color: string;
}

export type HierarchicalLevel = 'Opérateur' | 'Technicien' | 'Responsable' | 'Directeur';
export type CompetencyType = 'Technique' | 'Comportementale' | 'Organisationnelle';

export interface Post {
  id: string;
  name: string;
  level: HierarchicalLevel;
  description: string;
  processId: string;
  mission?: string;
  activites?: string[];
  activitesCompetences?: Record<string, string[]>;
  superieurHierarchique?: string;
  lieuTravail?: string;
  dateFiche?: string;
  qualitesPersonnelles?: string[];
  conditionsTravail?: string;
  kpis?: string[];
}

export interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  matricule: string;
  email: string;
  phone: string;
  hireDate: string;
  postId: string;
  processId: string;
}

export interface Competency {
  id: string;
  name: string;
  category: string;
  type: CompetencyType;
  requiredLevel: 1 | 2 | 3 | 4 | 5;
  postId: string;
}

export interface Evaluation {
  employeeId: string;
  postId: string;
  scores: Record<string, 1 | 2 | 3 | 4 | 5>;
  date?: string;
}

export type ActionPriority = 'Critique' | 'Haute' | 'Moyenne';
export type ActionType = 'Formation' | 'Recrutement' | 'Coaching' | 'Certification' | 'Mobilité';

export interface AIAction {
  priorite: ActionPriority;
  titre: string;
  description: string;
  competences: string[];
  type: ActionType;
  duree: string;
  impact: string;
  objectifs?: string[];
  etapes?: { phase: string; description: string; duree: string }[];
  ressources?: string[];
  kpis?: string[];
  budget?: string;
  responsable?: string;
}

export const LEVEL_LABELS: Record<number, { label: string; description: string }> = {
  1: { label: 'Débutant', description: 'Connaissance théorique de base, nécessite un accompagnement constant' },
  2: { label: 'En formation', description: 'Peut exécuter des tâches simples sous supervision' },
  3: { label: 'Autonome', description: 'Autonome sur les tâches courantes, maîtrise les fondamentaux' },
  4: { label: 'Confirmé', description: 'Maîtrise complète, capable de former et résoudre des problèmes complexes' },
  5: { label: 'Expert', description: 'Référent reconnu, innove et définit les meilleures pratiques' },
};

// Coefficient for weighted score calculation
export const COMPETENCY_COEFFICIENTS: Record<CompetencyType, number> = {
  'Technique': 1,
  'Comportementale': 1,
  'Organisationnelle': 1,
};

// Helper to calculate weighted score
export function calculateWeightedScore(
  competencies: Competency[],
  scores: Record<string, number>
): { score: number; maxScore: number; percentage: number } {
  let weightedReal = 0;
  let weightedMax = 0;

  competencies.forEach(comp => {
    const coeff = COMPETENCY_COEFFICIENTS[comp.type] || 1;
    const realScore = scores[comp.id] || 0;
    if (realScore > 0) {
      weightedReal += realScore * coeff;
    }
    weightedMax += comp.requiredLevel * coeff;
  });

  const percentage = weightedMax > 0 ? Math.min((weightedReal / weightedMax) * 100, 100) : 0;
  return { score: weightedReal, maxScore: weightedMax, percentage };
}
