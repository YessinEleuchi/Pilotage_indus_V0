---
name: Persistance des données
description: Toutes les données (RH et Production) sont stockées dans Supabase. Plus de localStorage.
type: feature
---
Toutes les données sont persistées dans Supabase (Lovable Cloud) :
- RH : tables hr_processes, hr_posts, hr_employees, hr_competencies, hr_evaluations
- Production : tables lignes, machines, productions, arrets, nc, etc.
- Le store Zustand (hrStore) sert uniquement de cache local, les opérations CRUD appellent Supabase
- fetchAll() est appelé automatiquement au chargement du store
