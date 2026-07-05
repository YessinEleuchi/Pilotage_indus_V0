import { create } from 'zustand';
import { supabase } from '@/integrations/supabase/client';
import type { Process, Post, Employee, Competency, Evaluation, AIAction } from '@/types/hr';

const DETERGENTS_EVALUATION_RESET_DATE = '2026-06-28';

const isCurrentEvaluationForUnit = (row: any, unite?: string) => {
  if (unite !== 'detergents') return true;
  const date = String(row?.date || '').slice(0, 10);
  return date >= DETERGENTS_EVALUATION_RESET_DATE;
};

interface HRState {
  processes: Process[];
  posts: Post[];
  employees: Employee[];
  competencies: Competency[];
  evaluations: Evaluation[];
  aiActions: AIAction[];
  aiLoading: boolean;
  loading: boolean;
  _unite: string;

  fetchAll: (unite?: string) => Promise<void>;
  addProcess: (p: Omit<Process, 'id'>) => void;
  updateProcess: (id: string, p: Partial<Process>) => void;
  deleteProcess: (id: string) => void;
  addPost: (p: Omit<Post, 'id'>) => void;
  updatePost: (id: string, p: Partial<Post>) => void;
  deletePost: (id: string) => void;
  addEmployee: (e: Omit<Employee, 'id'>) => void;
  updateEmployee: (id: string, e: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  addCompetency: (c: Omit<Competency, 'id'>) => void;
  updateCompetency: (id: string, c: Partial<Competency>) => void;
  deleteCompetency: (id: string) => void;
  saveEvaluation: (ev: Evaluation) => void;
  setAIActions: (actions: AIAction[]) => void;
  setAILoading: (loading: boolean) => void;
}

// Map DB row to local type
const mapProcess = (r: any): Process => ({ id: r.id, name: r.name, description: r.description || '', color: r.color || '#3B82F6' });
const mapPost = (r: any): Post => ({
  id: r.id, name: r.name, level: r.level || 'Opérateur', description: r.description || '',
  processId: r.process_id,
  mission: r.mission || undefined,
  activites: r.activites || undefined,
  activitesCompetences: r.activites_competences || undefined,
  superieurHierarchique: r.superieur_hierarchique || undefined,
  lieuTravail: r.lieu_travail || undefined,
  dateFiche: r.date_fiche || undefined,
  qualitesPersonnelles: r.qualites_personnelles || undefined,
  conditionsTravail: r.conditions_travail || undefined,
  kpis: r.kpis || undefined,
});
const mapEmployee = (r: any): Employee => ({
  id: r.id, firstName: r.first_name, lastName: r.last_name, matricule: r.matricule || '',
  email: r.email || '', phone: r.phone || '', hireDate: r.hire_date || '',
  postId: r.post_id, processId: r.process_id,
});
const mapCompetency = (r: any): Competency => ({
  id: r.id, name: r.name, category: '', type: r.type || 'Technique',
  requiredLevel: r.required_level || 3, postId: r.post_id,
});
const mapEvaluation = (r: any): Evaluation => ({
  employeeId: r.employee_id, postId: r.post_id,
  scores: (r.scores || {}) as Record<string, 1|2|3|4|5>,
  date: r.date || undefined,
});

export const useHRStore = create<HRState>()((set, get) => ({
  processes: [],
  posts: [],
  employees: [],
  competencies: [],
  evaluations: [],
  aiActions: [],
  aiLoading: false,
  loading: true,
  _unite: 'detergents' as string,

  fetchAll: async (unite?: string) => {
    set({ loading: true, _unite: unite || 'detergents' });
    let procQ = supabase.from('hr_processes').select('*').order('created_at');
    let postQ = supabase.from('hr_posts').select('*').order('created_at');
    let empQ = supabase.from('hr_employees').select('*').order('created_at');
    let compQ = supabase.from('hr_competencies').select('*').order('created_at');
    let evalQ = supabase.from('hr_evaluations').select('*').order('created_at');
    if (unite) {
      procQ = procQ.eq('unite', unite);
      postQ = postQ.eq('unite', unite);
      empQ = empQ.eq('unite', unite);
      compQ = compQ.eq('unite', unite);
      evalQ = evalQ.eq('unite', unite);
    }
    const [proc, post, emp, comp, evalRes] = await Promise.all([procQ, postQ, empQ, compQ, evalQ]);
    set({
      processes: (proc.data || []).map(mapProcess),
      posts: (post.data || []).map(mapPost),
      employees: (emp.data || []).map(mapEmployee),
      competencies: (comp.data || []).map(mapCompetency),
      evaluations: (evalRes.data || []).filter(row => isCurrentEvaluationForUnit(row, unite)).map(mapEvaluation),
      loading: false,
    });
  },

  addProcess: async (p) => {
    const { data, error } = await supabase.from('hr_processes').insert({
      name: p.name, description: p.description, color: p.color,
      unite: get()._unite || 'detergents',
    } as any).select().single();
    if (data && !error) {
      set(s => ({ processes: [...s.processes, mapProcess(data)] }));
    }
  },
  updateProcess: async (id, p) => {
    const update: any = {};
    if (p.name !== undefined) update.name = p.name;
    if (p.description !== undefined) update.description = p.description;
    if (p.color !== undefined) update.color = p.color;
    await supabase.from('hr_processes').update(update).eq('id', id);
    set(s => ({ processes: s.processes.map(x => x.id === id ? { ...x, ...p } : x) }));
  },
  deleteProcess: async (id) => {
    await supabase.from('hr_processes').delete().eq('id', id);
    set(s => ({
      processes: s.processes.filter(x => x.id !== id),
      posts: s.posts.filter(x => x.processId !== id),
      employees: s.employees.filter(x => x.processId !== id),
    }));
  },

  addPost: async (p) => {
    const { data, error } = await supabase.from('hr_posts').insert({
      name: p.name, level: p.level, description: p.description,
      process_id: p.processId, mission: p.mission || null,
      activites: p.activites || [], superieur_hierarchique: p.superieurHierarchique || null,
      lieu_travail: p.lieuTravail || null, date_fiche: p.dateFiche || null,
      unite: get()._unite || 'detergents',
    } as any).select().single();
    if (data && !error) {
      set(s => ({ posts: [...s.posts, mapPost(data)] }));
    }
  },
  updatePost: async (id, p) => {
    const update: any = {};
    if (p.name !== undefined) update.name = p.name;
    if (p.level !== undefined) update.level = p.level;
    if (p.description !== undefined) update.description = p.description;
    if (p.processId !== undefined) update.process_id = p.processId;
    if (p.mission !== undefined) update.mission = p.mission;
    if (p.activites !== undefined) update.activites = p.activites;
    if ((p as any).activitesCompetences !== undefined) update.activites_competences = (p as any).activitesCompetences;
    if (p.superieurHierarchique !== undefined) update.superieur_hierarchique = p.superieurHierarchique;
    if (p.lieuTravail !== undefined) update.lieu_travail = p.lieuTravail;
    if (p.dateFiche !== undefined) update.date_fiche = p.dateFiche;
    if (p.qualitesPersonnelles !== undefined) update.qualites_personnelles = p.qualitesPersonnelles;
    if (p.conditionsTravail !== undefined) update.conditions_travail = p.conditionsTravail;
    if (p.kpis !== undefined) update.kpis = p.kpis;
    await supabase.from('hr_posts').update(update).eq('id', id);
    set(s => ({ posts: s.posts.map(x => x.id === id ? { ...x, ...p } : x) }));
  },
  deletePost: async (id) => {
    await supabase.from('hr_posts').delete().eq('id', id);
    set(s => ({
      posts: s.posts.filter(x => x.id !== id),
      employees: s.employees.filter(x => x.postId !== id),
      competencies: s.competencies.filter(x => x.postId !== id),
    }));
  },

  addEmployee: async (e) => {
    const { data, error } = await supabase.from('hr_employees').insert({
      first_name: e.firstName, last_name: e.lastName, matricule: e.matricule,
      email: e.email, phone: e.phone, hire_date: e.hireDate,
      post_id: e.postId, process_id: e.processId,
      unite: get()._unite || 'detergents',
    } as any).select().single();
    if (data && !error) {
      set(s => ({ employees: [...s.employees, mapEmployee(data)] }));
    }
  },
  updateEmployee: async (id, e) => {
    const update: any = {};
    if (e.firstName !== undefined) update.first_name = e.firstName;
    if (e.lastName !== undefined) update.last_name = e.lastName;
    if (e.matricule !== undefined) update.matricule = e.matricule;
    if (e.email !== undefined) update.email = e.email;
    if (e.phone !== undefined) update.phone = e.phone;
    if (e.hireDate !== undefined) update.hire_date = e.hireDate;
    if (e.postId !== undefined) update.post_id = e.postId;
    if (e.processId !== undefined) update.process_id = e.processId;
    await supabase.from('hr_employees').update(update).eq('id', id);
    set(s => ({ employees: s.employees.map(x => x.id === id ? { ...x, ...e } : x) }));
  },
  deleteEmployee: async (id) => {
    await supabase.from('hr_employees').delete().eq('id', id);
    set(s => ({ employees: s.employees.filter(x => x.id !== id) }));
  },

  addCompetency: async (c) => {
    const { data, error } = await supabase.from('hr_competencies').insert({
      name: c.name, type: c.type, required_level: c.requiredLevel, post_id: c.postId,
      unite: get()._unite || 'detergents',
    } as any).select().single();
    if (data && !error) {
      const mapped = mapCompetency(data);
      set(s => ({ competencies: [...s.competencies, mapped] }));
      return mapped;
    }
    return null;
  },

  updateCompetency: async (id, c) => {
    const update: any = {};
    if (c.name !== undefined) update.name = c.name;
    if (c.type !== undefined) update.type = c.type;
    if (c.requiredLevel !== undefined) update.required_level = c.requiredLevel;
    if (c.postId !== undefined) update.post_id = c.postId;
    await supabase.from('hr_competencies').update(update).eq('id', id);
    set(s => ({ competencies: s.competencies.map(x => x.id === id ? { ...x, ...c } : x) }));
  },
  deleteCompetency: async (id) => {
    await supabase.from('hr_competencies').delete().eq('id', id);
    set(s => ({ competencies: s.competencies.filter(x => x.id !== id) }));
  },

  saveEvaluation: async (ev) => {
    await supabase.from('hr_evaluations').insert({
      employee_id: ev.employeeId, post_id: ev.postId,
      scores: ev.scores, date: ev.date || null,
      unite: get()._unite || 'detergents',
    } as any);
    set(s => ({ evaluations: [...s.evaluations, ev] }));
  },

  setAIActions: (actions) => set({ aiActions: actions }),
  setAILoading: (loading) => set({ aiLoading: loading }),
}));

// No auto-fetch — components call fetchAll(unite) after auth is resolved
