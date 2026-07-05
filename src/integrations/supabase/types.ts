export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accidents: {
        Row: {
          actions_correctives: string | null
          actions_immediates: string | null
          actions_preventives: string | null
          activite_moment: string | null
          causes_immediates: string | null
          causes_profondes: Json | null
          commentaire_validation: string | null
          created_at: string
          date_accident: string
          date_declaration: string | null
          date_limite_actions: string | null
          date_reprise: string | null
          date_validation: string | null
          description: string | null
          employe_id: string
          epi_manquants: string | null
          epi_portes: string | null
          equipement_id: string | null
          equipement_implique: string | null
          gravite: string
          heure_accident: string | null
          hospitalisation: string | null
          id: string
          jours_arret: number | null
          jours_arret_previsionnels: number | null
          jours_arret_reels: number | null
          lieu: string | null
          ligne_id: string | null
          nature_blessure: string | null
          numero_accident: string
          partie_corps: string | null
          photo_url: string | null
          pourquoi_1: string | null
          pourquoi_2: string | null
          pourquoi_3: string | null
          pourquoi_4: string | null
          pourquoi_5: string | null
          responsable_actions_id: string | null
          soins: string | null
          statut_actions: string
          statut_enquete: string
          temoins: string | null
          unite: string
          valide_par_id: string | null
          zone_lieu: string | null
        }
        Insert: {
          actions_correctives?: string | null
          actions_immediates?: string | null
          actions_preventives?: string | null
          activite_moment?: string | null
          causes_immediates?: string | null
          causes_profondes?: Json | null
          commentaire_validation?: string | null
          created_at?: string
          date_accident?: string
          date_declaration?: string | null
          date_limite_actions?: string | null
          date_reprise?: string | null
          date_validation?: string | null
          description?: string | null
          employe_id: string
          epi_manquants?: string | null
          epi_portes?: string | null
          equipement_id?: string | null
          equipement_implique?: string | null
          gravite?: string
          heure_accident?: string | null
          hospitalisation?: string | null
          id?: string
          jours_arret?: number | null
          jours_arret_previsionnels?: number | null
          jours_arret_reels?: number | null
          lieu?: string | null
          ligne_id?: string | null
          nature_blessure?: string | null
          numero_accident: string
          partie_corps?: string | null
          photo_url?: string | null
          pourquoi_1?: string | null
          pourquoi_2?: string | null
          pourquoi_3?: string | null
          pourquoi_4?: string | null
          pourquoi_5?: string | null
          responsable_actions_id?: string | null
          soins?: string | null
          statut_actions?: string
          statut_enquete?: string
          temoins?: string | null
          unite?: string
          valide_par_id?: string | null
          zone_lieu?: string | null
        }
        Update: {
          actions_correctives?: string | null
          actions_immediates?: string | null
          actions_preventives?: string | null
          activite_moment?: string | null
          causes_immediates?: string | null
          causes_profondes?: Json | null
          commentaire_validation?: string | null
          created_at?: string
          date_accident?: string
          date_declaration?: string | null
          date_limite_actions?: string | null
          date_reprise?: string | null
          date_validation?: string | null
          description?: string | null
          employe_id?: string
          epi_manquants?: string | null
          epi_portes?: string | null
          equipement_id?: string | null
          equipement_implique?: string | null
          gravite?: string
          heure_accident?: string | null
          hospitalisation?: string | null
          id?: string
          jours_arret?: number | null
          jours_arret_previsionnels?: number | null
          jours_arret_reels?: number | null
          lieu?: string | null
          ligne_id?: string | null
          nature_blessure?: string | null
          numero_accident?: string
          partie_corps?: string | null
          photo_url?: string | null
          pourquoi_1?: string | null
          pourquoi_2?: string | null
          pourquoi_3?: string | null
          pourquoi_4?: string | null
          pourquoi_5?: string | null
          responsable_actions_id?: string | null
          soins?: string | null
          statut_actions?: string
          statut_enquete?: string
          temoins?: string | null
          unite?: string
          valide_par_id?: string | null
          zone_lieu?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "accidents_equipement_id_fkey"
            columns: ["equipement_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accidents_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      affectations: {
        Row: {
          created_at: string
          employe_id: string
          id: string
          ligne_id: string
          machine_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          employe_id: string
          id?: string
          ligne_id: string
          machine_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          employe_id?: string
          id?: string
          ligne_id?: string
          machine_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "affectations_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "affectations_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
      affectations_detergents: {
        Row: {
          created_at: string
          date: string
          id: string
          ligne_id: string
          operateur_id: string
          poste_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          date?: string
          id?: string
          ligne_id: string
          operateur_id: string
          poste_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          ligne_id?: string
          operateur_id?: string
          poste_id?: string
          unite?: string
        }
        Relationships: []
      }
      affectations_soufflage: {
        Row: {
          created_at: string
          date: string
          equipe_id: string
          id: string
          machine_id: string
          operateur_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          date?: string
          equipe_id: string
          id?: string
          machine_id: string
          operateur_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          equipe_id?: string
          id?: string
          machine_id?: string
          operateur_id?: string
          unite?: string
        }
        Relationships: []
      }
      alertes_config: {
        Row: {
          alertes_email: boolean
          created_at: string
          destinataires_emails: string[]
          id: string
          module: string
          seuil_hebdomadaire: number
          seuil_mensuel: number
          seuil_recurrence: number
          updated_at: string
        }
        Insert: {
          alertes_email?: boolean
          created_at?: string
          destinataires_emails?: string[]
          id?: string
          module: string
          seuil_hebdomadaire?: number
          seuil_mensuel?: number
          seuil_recurrence?: number
          updated_at?: string
        }
        Update: {
          alertes_email?: boolean
          created_at?: string
          destinataires_emails?: string[]
          id?: string
          module?: string
          seuil_hebdomadaire?: number
          seuil_mensuel?: number
          seuil_recurrence?: number
          updated_at?: string
        }
        Relationships: []
      }
      alertes_log_emails: {
        Row: {
          alerte_id: string | null
          date_envoi: string
          destinataire: string
          erreur: string | null
          id: string
          status: string
        }
        Insert: {
          alerte_id?: string | null
          date_envoi?: string
          destinataire: string
          erreur?: string | null
          id?: string
          status: string
        }
        Update: {
          alerte_id?: string | null
          date_envoi?: string
          destinataire?: string
          erreur?: string | null
          id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "alertes_log_emails_alerte_id_fkey"
            columns: ["alerte_id"]
            isOneToOne: false
            referencedRelation: "alertes_nc"
            referencedColumns: ["id"]
          },
        ]
      }
      alertes_nc: {
        Row: {
          created_at: string
          date_declenchement: string
          email_envoye: boolean
          id: string
          ligne_equipe: string | null
          lue: boolean
          module: string
          operateur_id: string | null
          operateur_nom: string
          poste_machine: string | null
          quantite_nc: number
          seuil: number
          signature: string | null
          type: string
        }
        Insert: {
          created_at?: string
          date_declenchement?: string
          email_envoye?: boolean
          id?: string
          ligne_equipe?: string | null
          lue?: boolean
          module: string
          operateur_id?: string | null
          operateur_nom: string
          poste_machine?: string | null
          quantite_nc: number
          seuil: number
          signature?: string | null
          type: string
        }
        Update: {
          created_at?: string
          date_declenchement?: string
          email_envoye?: boolean
          id?: string
          ligne_equipe?: string | null
          lue?: boolean
          module?: string
          operateur_id?: string | null
          operateur_nom?: string
          poste_machine?: string | null
          quantite_nc?: number
          seuil?: number
          signature?: string | null
          type?: string
        }
        Relationships: []
      }
      amdec: {
        Row: {
          action_preventive: string | null
          cause: string
          created_at: string
          date_cloture: string | null
          date_limite: string | null
          detectabilite: number
          effet: string
          frequence: number
          gravite: number
          id: string
          ipr: number
          ligne_id: string | null
          machine_id: string | null
          mode_defaillance: string
          nc_id: string | null
          responsable: string | null
          unite: string
        }
        Insert: {
          action_preventive?: string | null
          cause: string
          created_at?: string
          date_cloture?: string | null
          date_limite?: string | null
          detectabilite?: number
          effet: string
          frequence?: number
          gravite?: number
          id?: string
          ipr?: number
          ligne_id?: string | null
          machine_id?: string | null
          mode_defaillance: string
          nc_id?: string | null
          responsable?: string | null
          unite?: string
        }
        Update: {
          action_preventive?: string | null
          cause?: string
          created_at?: string
          date_cloture?: string | null
          date_limite?: string | null
          detectabilite?: number
          effet?: string
          frequence?: number
          gravite?: number
          id?: string
          ipr?: number
          ligne_id?: string | null
          machine_id?: string | null
          mode_defaillance?: string
          nc_id?: string | null
          responsable?: string | null
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "amdec_nc_id_fkey"
            columns: ["nc_id"]
            isOneToOne: false
            referencedRelation: "nc"
            referencedColumns: ["id"]
          },
        ]
      }
      arrets: {
        Row: {
          created_at: string
          date: string
          description: string | null
          duree_minutes: number
          heure_debut: string
          heure_fin: string
          id: string
          ligne_id: string
          machine_id: string | null
          operateur_id: string
          poste_id: string | null
          type_arret: string
          unite: string
        }
        Insert: {
          created_at?: string
          date?: string
          description?: string | null
          duree_minutes?: number
          heure_debut: string
          heure_fin: string
          id?: string
          ligne_id: string
          machine_id?: string | null
          operateur_id: string
          poste_id?: string | null
          type_arret: string
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          description?: string | null
          duree_minutes?: number
          heure_debut?: string
          heure_fin?: string
          id?: string
          ligne_id?: string
          machine_id?: string | null
          operateur_id?: string
          poste_id?: string | null
          type_arret?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "arrets_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "arrets_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
      controles_conditionnement: {
        Row: {
          contenance: string
          created_at: string
          date_controle: string
          dlc: string | null
          heure_debut_production: string | null
          heure_fin_production: string | null
          id: string
          lot: string | null
          nombre_palette: number | null
          produit_id: string
          responsable_cq_id: string
          samples: Json
          statut: string
          unite: string
        }
        Insert: {
          contenance: string
          created_at?: string
          date_controle?: string
          dlc?: string | null
          heure_debut_production?: string | null
          heure_fin_production?: string | null
          id?: string
          lot?: string | null
          nombre_palette?: number | null
          produit_id: string
          responsable_cq_id: string
          samples?: Json
          statut?: string
          unite?: string
        }
        Update: {
          contenance?: string
          created_at?: string
          date_controle?: string
          dlc?: string | null
          heure_debut_production?: string | null
          heure_fin_production?: string | null
          id?: string
          lot?: string | null
          nombre_palette?: number | null
          produit_id?: string
          responsable_cq_id?: string
          samples?: Json
          statut?: string
          unite?: string
        }
        Relationships: []
      }
      controles_qualite: {
        Row: {
          created_at: string
          date_controle: string
          heure_controle: string
          heure_test_1: string | null
          heure_test_2: string | null
          heure_test_3: string | null
          heure_test_4: string | null
          id: string
          ligne_id: string
          moyenne_finale: number | null
          nb_tetes: number
          produit_id: string
          responsable_cq_id: string
          statut: string
          test_1: number | null
          test_2: number | null
          test_3: number | null
          test_4: number | null
          unite: string
          valeur_max: number
          valeur_min: number
        }
        Insert: {
          created_at?: string
          date_controle?: string
          heure_controle?: string
          heure_test_1?: string | null
          heure_test_2?: string | null
          heure_test_3?: string | null
          heure_test_4?: string | null
          id?: string
          ligne_id: string
          moyenne_finale?: number | null
          nb_tetes?: number
          produit_id: string
          responsable_cq_id: string
          statut?: string
          test_1?: number | null
          test_2?: number | null
          test_3?: number | null
          test_4?: number | null
          unite?: string
          valeur_max: number
          valeur_min: number
        }
        Update: {
          created_at?: string
          date_controle?: string
          heure_controle?: string
          heure_test_1?: string | null
          heure_test_2?: string | null
          heure_test_3?: string | null
          heure_test_4?: string | null
          id?: string
          ligne_id?: string
          moyenne_finale?: number | null
          nb_tetes?: number
          produit_id?: string
          responsable_cq_id?: string
          statut?: string
          test_1?: number | null
          test_2?: number | null
          test_3?: number | null
          test_4?: number | null
          unite?: string
          valeur_max?: number
          valeur_min?: number
        }
        Relationships: []
      }
      controles_qualite_soufflage: {
        Row: {
          contenance_value: string | null
          controleur_id: string
          created_at: string
          date_controle: string
          heure_debut_production: string | null
          heure_fin_production: string | null
          id: string
          lot: string | null
          machine_id: string
          nb_galons: number | null
          observations: string | null
          page_number: number | null
          preforme: string | null
          produit_id: string
          reference: string | null
          samples: Json
          statut: string
          total_c: number
          total_na: number
          total_nc: number
          unite: string
        }
        Insert: {
          contenance_value?: string | null
          controleur_id: string
          created_at?: string
          date_controle?: string
          heure_debut_production?: string | null
          heure_fin_production?: string | null
          id?: string
          lot?: string | null
          machine_id: string
          nb_galons?: number | null
          observations?: string | null
          page_number?: number | null
          preforme?: string | null
          produit_id: string
          reference?: string | null
          samples?: Json
          statut?: string
          total_c?: number
          total_na?: number
          total_nc?: number
          unite?: string
        }
        Update: {
          contenance_value?: string | null
          controleur_id?: string
          created_at?: string
          date_controle?: string
          heure_debut_production?: string | null
          heure_fin_production?: string | null
          id?: string
          lot?: string | null
          machine_id?: string
          nb_galons?: number | null
          observations?: string | null
          page_number?: number | null
          preforme?: string | null
          produit_id?: string
          reference?: string | null
          samples?: Json
          statut?: string
          total_c?: number
          total_na?: number
          total_nc?: number
          unite?: string
        }
        Relationships: []
      }
      det_competences: {
        Row: {
          created_at: string
          description: string | null
          id: string
          nom: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          nom?: string
        }
        Relationships: []
      }
      det_competences_requises: {
        Row: {
          competence_id: string
          created_at: string
          id: string
          niveau_requis: number
          poste_id: string
        }
        Insert: {
          competence_id: string
          created_at?: string
          id?: string
          niveau_requis?: number
          poste_id: string
        }
        Update: {
          competence_id?: string
          created_at?: string
          id?: string
          niveau_requis?: number
          poste_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "det_competences_requises_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "det_competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "det_competences_requises_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "det_postes_competences"
            referencedColumns: ["id"]
          },
        ]
      }
      det_evaluations_competences: {
        Row: {
          competence_id: string
          created_at: string
          date_evaluation: string
          id: string
          niveau_reel: number
          operateur_id: string
          poste_id: string
        }
        Insert: {
          competence_id: string
          created_at?: string
          date_evaluation?: string
          id?: string
          niveau_reel: number
          operateur_id: string
          poste_id: string
        }
        Update: {
          competence_id?: string
          created_at?: string
          date_evaluation?: string
          id?: string
          niveau_reel?: number
          operateur_id?: string
          poste_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "det_evaluations_competences_competence_id_fkey"
            columns: ["competence_id"]
            isOneToOne: false
            referencedRelation: "det_competences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "det_evaluations_competences_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "det_postes_competences"
            referencedColumns: ["id"]
          },
        ]
      }
      det_polyvalence_config: {
        Row: {
          id: number
          seuil_competence: number
          updated_at: string
        }
        Insert: {
          id?: number
          seuil_competence?: number
          updated_at?: string
        }
        Update: {
          id?: number
          seuil_competence?: number
          updated_at?: string
        }
        Relationships: []
      }
      det_postes_competences: {
        Row: {
          created_at: string
          description: string | null
          id: string
          nom: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          nom: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          nom?: string
        }
        Relationships: []
      }
      equipes: {
        Row: {
          couleur: string
          created_at: string
          duree_minutes: number
          heure_debut: string
          heure_fin: string
          id: string
          nom: string
          unite: string
        }
        Insert: {
          couleur?: string
          created_at?: string
          duree_minutes?: number
          heure_debut: string
          heure_fin: string
          id?: string
          nom: string
          unite?: string
        }
        Update: {
          couleur?: string
          created_at?: string
          duree_minutes?: number
          heure_debut?: string
          heure_fin?: string
          id?: string
          nom?: string
          unite?: string
        }
        Relationships: []
      }
      exigences_poste: {
        Row: {
          competence_nom: string
          created_at: string
          id: string
          niveau_requis: number
          poste_id: string
          updated_at: string
        }
        Insert: {
          competence_nom: string
          created_at?: string
          id?: string
          niveau_requis: number
          poste_id: string
          updated_at?: string
        }
        Update: {
          competence_nom?: string
          created_at?: string
          id?: string
          niveau_requis?: number
          poste_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exigences_poste_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "postes_detergents"
            referencedColumns: ["id"]
          },
        ]
      }
      formations: {
        Row: {
          compte_rendu: string | null
          contenu: string | null
          cout: number | null
          created_at: string
          date: string
          date_cloture: string | null
          date_fin: string | null
          duree_heures: number
          formateur_id: string
          formateur_nom: string | null
          heure_debut: string
          heure_fin: string
          heures_par_jour: number | null
          id: string
          note: number | null
          objectifs: string | null
          organisme: string | null
          statut: string
          titre: string
          type: string
          unite: string
        }
        Insert: {
          compte_rendu?: string | null
          contenu?: string | null
          cout?: number | null
          created_at?: string
          date: string
          date_cloture?: string | null
          date_fin?: string | null
          duree_heures?: number
          formateur_id: string
          formateur_nom?: string | null
          heure_debut: string
          heure_fin: string
          heures_par_jour?: number | null
          id?: string
          note?: number | null
          objectifs?: string | null
          organisme?: string | null
          statut?: string
          titre: string
          type?: string
          unite?: string
        }
        Update: {
          compte_rendu?: string | null
          contenu?: string | null
          cout?: number | null
          created_at?: string
          date?: string
          date_cloture?: string | null
          date_fin?: string | null
          duree_heures?: number
          formateur_id?: string
          formateur_nom?: string | null
          heure_debut?: string
          heure_fin?: string
          heures_par_jour?: number | null
          id?: string
          note?: number | null
          objectifs?: string | null
          organisme?: string | null
          statut?: string
          titre?: string
          type?: string
          unite?: string
        }
        Relationships: []
      }
      formations_detergents: {
        Row: {
          cout: number
          created_at: string
          date_fin_formation: string | null
          date_formation: string
          duree_heures: number
          formateur: string | null
          id: string
          ligne_id: string
          operateur_id: string
          organisme: string
          periode_apres_jours: number
          periode_avant_jours: number
          poste_id: string
          seuil_efficacite: number
          unite: string
        }
        Insert: {
          cout?: number
          created_at?: string
          date_fin_formation?: string | null
          date_formation: string
          duree_heures?: number
          formateur?: string | null
          id?: string
          ligne_id: string
          operateur_id: string
          organisme?: string
          periode_apres_jours?: number
          periode_avant_jours?: number
          poste_id: string
          seuil_efficacite?: number
          unite?: string
        }
        Update: {
          cout?: number
          created_at?: string
          date_fin_formation?: string | null
          date_formation?: string
          duree_heures?: number
          formateur?: string | null
          id?: string
          ligne_id?: string
          operateur_id?: string
          organisme?: string
          periode_apres_jours?: number
          periode_avant_jours?: number
          poste_id?: string
          seuil_efficacite?: number
          unite?: string
        }
        Relationships: []
      }
      formations_participants: {
        Row: {
          created_at: string
          employe_id: string
          formation_id: string
          id: string
          present: boolean
          unite: string
        }
        Insert: {
          created_at?: string
          employe_id: string
          formation_id: string
          id?: string
          present?: boolean
          unite?: string
        }
        Update: {
          created_at?: string
          employe_id?: string
          formation_id?: string
          id?: string
          present?: boolean
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "formations_participants_formation_id_fkey"
            columns: ["formation_id"]
            isOneToOne: false
            referencedRelation: "formations"
            referencedColumns: ["id"]
          },
        ]
      }
      formations_soufflage: {
        Row: {
          categorie: string | null
          cout: number
          created_at: string
          date_fin_formation: string | null
          date_formation: string
          duree_heures: number
          equipe_id: string | null
          formateur: string | null
          id: string
          machine_id: string | null
          operateur_id: string
          organisme: string | null
          participants: string[]
          periode_apres_jours: number
          periode_avant_jours: number
          seuil_efficacite: number
          type: string
          unite: string
        }
        Insert: {
          categorie?: string | null
          cout?: number
          created_at?: string
          date_fin_formation?: string | null
          date_formation: string
          duree_heures?: number
          equipe_id?: string | null
          formateur?: string | null
          id?: string
          machine_id?: string | null
          operateur_id: string
          organisme?: string | null
          participants?: string[]
          periode_apres_jours?: number
          periode_avant_jours?: number
          seuil_efficacite?: number
          type?: string
          unite?: string
        }
        Update: {
          categorie?: string | null
          cout?: number
          created_at?: string
          date_fin_formation?: string | null
          date_formation?: string
          duree_heures?: number
          equipe_id?: string | null
          formateur?: string | null
          id?: string
          machine_id?: string | null
          operateur_id?: string
          organisme?: string | null
          participants?: string[]
          periode_apres_jours?: number
          periode_avant_jours?: number
          seuil_efficacite?: number
          type?: string
          unite?: string
        }
        Relationships: []
      }
      fournisseurs: {
        Row: {
          contact_nom: string | null
          created_at: string
          email: string | null
          id: string
          nom: string
          reference: string | null
          statut: string
          telephone: string | null
          unite: string
        }
        Insert: {
          contact_nom?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom: string
          reference?: string | null
          statut?: string
          telephone?: string | null
          unite?: string
        }
        Update: {
          contact_nom?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nom?: string
          reference?: string | null
          statut?: string
          telephone?: string | null
          unite?: string
        }
        Relationships: []
      }
      fournisseurs_matieres: {
        Row: {
          created_at: string
          fournisseur_id: string
          id: string
          matiere_premiere_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          fournisseur_id: string
          id?: string
          matiere_premiere_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          fournisseur_id?: string
          id?: string
          matiere_premiere_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "fournisseurs_matieres_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fournisseurs_matieres_matiere_premiere_id_fkey"
            columns: ["matiere_premiere_id"]
            isOneToOne: false
            referencedRelation: "matieres_premieres"
            referencedColumns: ["id"]
          },
        ]
      }
      fournisseurs_produits: {
        Row: {
          fournisseur_id: string
          id: string
          produit_id: string
          unite: string
        }
        Insert: {
          fournisseur_id: string
          id?: string
          produit_id: string
          unite?: string
        }
        Update: {
          fournisseur_id?: string
          id?: string
          produit_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "fournisseurs_produits_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fournisseurs_produits_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_competencies: {
        Row: {
          created_at: string
          id: string
          name: string
          post_id: string
          required_level: number
          type: string
          unite: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          post_id: string
          required_level?: number
          type?: string
          unite?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          post_id?: string
          required_level?: number
          type?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_competencies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hr_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_employees: {
        Row: {
          created_at: string
          email: string
          first_name: string
          hire_date: string
          id: string
          last_name: string
          matricule: string
          phone: string
          post_id: string
          process_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          email?: string
          first_name: string
          hire_date?: string
          id?: string
          last_name: string
          matricule?: string
          phone?: string
          post_id: string
          process_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          email?: string
          first_name?: string
          hire_date?: string
          id?: string
          last_name?: string
          matricule?: string
          phone?: string
          post_id?: string
          process_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_employees_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hr_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_employees_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "hr_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_evaluations: {
        Row: {
          created_at: string
          date: string | null
          employee_id: string
          id: string
          post_id: string
          scores: Json
          unite: string
        }
        Insert: {
          created_at?: string
          date?: string | null
          employee_id: string
          id?: string
          post_id: string
          scores?: Json
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string | null
          employee_id?: string
          id?: string
          post_id?: string
          scores?: Json
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_evaluations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hr_evaluations_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "hr_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_posts: {
        Row: {
          activites: Json | null
          activites_competences: Json | null
          conditions_travail: string | null
          created_at: string
          date_fiche: string | null
          description: string
          id: string
          kpis: Json | null
          level: string
          lieu_travail: string | null
          mission: string | null
          name: string
          process_id: string
          qualites_personnelles: Json | null
          superieur_hierarchique: string | null
          unite: string
        }
        Insert: {
          activites?: Json | null
          activites_competences?: Json | null
          conditions_travail?: string | null
          created_at?: string
          date_fiche?: string | null
          description?: string
          id?: string
          kpis?: Json | null
          level?: string
          lieu_travail?: string | null
          mission?: string | null
          name: string
          process_id: string
          qualites_personnelles?: Json | null
          superieur_hierarchique?: string | null
          unite?: string
        }
        Update: {
          activites?: Json | null
          activites_competences?: Json | null
          conditions_travail?: string | null
          created_at?: string
          date_fiche?: string | null
          description?: string
          id?: string
          kpis?: Json | null
          level?: string
          lieu_travail?: string | null
          mission?: string | null
          name?: string
          process_id?: string
          qualites_personnelles?: Json | null
          superieur_hierarchique?: string | null
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "hr_posts_process_id_fkey"
            columns: ["process_id"]
            isOneToOne: false
            referencedRelation: "hr_processes"
            referencedColumns: ["id"]
          },
        ]
      }
      hr_processes: {
        Row: {
          color: string
          created_at: string
          description: string
          id: string
          name: string
          unite: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string
          id?: string
          name: string
          unite?: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string
          id?: string
          name?: string
          unite?: string
        }
        Relationships: []
      }
      jours_non_travailles: {
        Row: {
          created_at: string
          date: string
          id: string
          ligne_id: string | null
          motif: string | null
          unite: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          ligne_id?: string | null
          motif?: string | null
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          ligne_id?: string | null
          motif?: string | null
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "jours_non_travailles_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      lignes: {
        Row: {
          cadence_nominale: number
          created_at: string
          description: string | null
          heures_ouverture_jour: number
          id: string
          localisation: string | null
          nb_tetes_remplissage: number
          nom: string
          responsable_id: string | null
          statut: string
          unite: string
        }
        Insert: {
          cadence_nominale?: number
          created_at?: string
          description?: string | null
          heures_ouverture_jour?: number
          id?: string
          localisation?: string | null
          nb_tetes_remplissage?: number
          nom: string
          responsable_id?: string | null
          statut?: string
          unite?: string
        }
        Update: {
          cadence_nominale?: number
          created_at?: string
          description?: string | null
          heures_ouverture_jour?: number
          id?: string
          localisation?: string | null
          nb_tetes_remplissage?: number
          nom?: string
          responsable_id?: string | null
          statut?: string
          unite?: string
        }
        Relationships: []
      }
      machines: {
        Row: {
          cadence_nominale: number
          created_at: string
          heures_ouverture_jour: number
          id: string
          indice_machine: string | null
          ligne_id: string
          nom: string
          reference: string | null
          responsable_id: string | null
          statut: string
          unite: string
        }
        Insert: {
          cadence_nominale?: number
          created_at?: string
          heures_ouverture_jour?: number
          id?: string
          indice_machine?: string | null
          ligne_id: string
          nom: string
          reference?: string | null
          responsable_id?: string | null
          statut?: string
          unite?: string
        }
        Update: {
          cadence_nominale?: number
          created_at?: string
          heures_ouverture_jour?: number
          id?: string
          indice_machine?: string | null
          ligne_id?: string
          nom?: string
          reference?: string | null
          responsable_id?: string | null
          statut?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "machines_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenances_preventives: {
        Row: {
          created_at: string
          date_prevue: string
          description: string | null
          duree_prevue_minutes: number
          heure_debut_prevue: string
          heure_fin_prevue: string
          id: string
          ligne_id: string
          machine_id: string
          statut: string
          technicien_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          date_prevue: string
          description?: string | null
          duree_prevue_minutes?: number
          heure_debut_prevue: string
          heure_fin_prevue: string
          id?: string
          ligne_id: string
          machine_id: string
          statut?: string
          technicien_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          date_prevue?: string
          description?: string | null
          duree_prevue_minutes?: number
          heure_debut_prevue?: string
          heure_fin_prevue?: string
          id?: string
          ligne_id?: string
          machine_id?: string
          statut?: string
          technicien_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "maintenances_preventives_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenances_preventives_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
        ]
      }
      matieres_premieres: {
        Row: {
          created_at: string
          id: string
          nom: string
          reference: string | null
          unite: string
          unite_mesure: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          reference?: string | null
          unite?: string
          unite_mesure?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          reference?: string | null
          unite?: string
          unite_mesure?: string | null
        }
        Relationships: []
      }
      nc: {
        Row: {
          action_corrective: string | null
          cause_5m: string
          commentaire_validation: string | null
          created_at: string
          date: string
          date_limite: string | null
          date_validation: string | null
          description: string | null
          est_nc_operateur: boolean
          fournisseur_id: string | null
          gravite: string
          heure: string | null
          id: string
          impact_trs: boolean
          ligne_id: string
          machine_id: string | null
          matiere_premiere_id: string | null
          nc_machine_cause_id: string | null
          observations: string | null
          operateur_id: string
          operateur_responsable_id: string | null
          poste_id: string | null
          preuve_url: string | null
          production_id: string | null
          produit_id: string | null
          quantite_nc: number
          reference_piece: string | null
          responsable_action: string | null
          statut_action: string
          unite: string
          valide_par: string | null
        }
        Insert: {
          action_corrective?: string | null
          cause_5m: string
          commentaire_validation?: string | null
          created_at?: string
          date?: string
          date_limite?: string | null
          date_validation?: string | null
          description?: string | null
          est_nc_operateur?: boolean
          fournisseur_id?: string | null
          gravite: string
          heure?: string | null
          id?: string
          impact_trs?: boolean
          ligne_id: string
          machine_id?: string | null
          matiere_premiere_id?: string | null
          nc_machine_cause_id?: string | null
          observations?: string | null
          operateur_id: string
          operateur_responsable_id?: string | null
          poste_id?: string | null
          preuve_url?: string | null
          production_id?: string | null
          produit_id?: string | null
          quantite_nc?: number
          reference_piece?: string | null
          responsable_action?: string | null
          statut_action?: string
          unite?: string
          valide_par?: string | null
        }
        Update: {
          action_corrective?: string | null
          cause_5m?: string
          commentaire_validation?: string | null
          created_at?: string
          date?: string
          date_limite?: string | null
          date_validation?: string | null
          description?: string | null
          est_nc_operateur?: boolean
          fournisseur_id?: string | null
          gravite?: string
          heure?: string | null
          id?: string
          impact_trs?: boolean
          ligne_id?: string
          machine_id?: string | null
          matiere_premiere_id?: string | null
          nc_machine_cause_id?: string | null
          observations?: string | null
          operateur_id?: string
          operateur_responsable_id?: string | null
          poste_id?: string | null
          preuve_url?: string | null
          production_id?: string | null
          produit_id?: string | null
          quantite_nc?: number
          reference_piece?: string | null
          responsable_action?: string | null
          statut_action?: string
          unite?: string
          valide_par?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nc_fournisseur_id_fkey"
            columns: ["fournisseur_id"]
            isOneToOne: false
            referencedRelation: "fournisseurs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_matiere_premiere_id_fkey"
            columns: ["matiere_premiere_id"]
            isOneToOne: false
            referencedRelation: "matieres_premieres"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_nc_machine_cause_id_fkey"
            columns: ["nc_machine_cause_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
        ]
      }
      nc_causes_5m: {
        Row: {
          cause: string
          created_at: string
          details: string | null
          fournisseur_id: string | null
          id: string
          machine_cause_id: string | null
          matiere_premiere_id: string | null
          nc_id: string
          operateur_responsable_id: string | null
          poste_id: string | null
          quantite: number
          unite: string
        }
        Insert: {
          cause: string
          created_at?: string
          details?: string | null
          fournisseur_id?: string | null
          id?: string
          machine_cause_id?: string | null
          matiere_premiere_id?: string | null
          nc_id: string
          operateur_responsable_id?: string | null
          poste_id?: string | null
          quantite?: number
          unite?: string
        }
        Update: {
          cause?: string
          created_at?: string
          details?: string | null
          fournisseur_id?: string | null
          id?: string
          machine_cause_id?: string | null
          matiere_premiere_id?: string | null
          nc_id?: string
          operateur_responsable_id?: string | null
          poste_id?: string | null
          quantite?: number
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "nc_causes_5m_nc_id_fkey"
            columns: ["nc_id"]
            isOneToOne: false
            referencedRelation: "nc"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_causes_5m_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "postes"
            referencedColumns: ["id"]
          },
        ]
      }
      nc_postes: {
        Row: {
          created_at: string
          id: string
          nc_id: string
          poste_id: string
          quantite: number
          unite: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          nc_id: string
          poste_id: string
          quantite?: number
          unite?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nc_id?: string
          poste_id?: string
          quantite?: number
          unite?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nc_postes_nc_id_fkey"
            columns: ["nc_id"]
            isOneToOne: false
            referencedRelation: "nc"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nc_postes_poste_id_fkey"
            columns: ["poste_id"]
            isOneToOne: false
            referencedRelation: "postes"
            referencedColumns: ["id"]
          },
        ]
      }
      postes: {
        Row: {
          created_at: string
          id: string
          ligne_id: string
          nb_operateurs_requis: number
          nom: string
          unite: string
        }
        Insert: {
          created_at?: string
          id?: string
          ligne_id: string
          nb_operateurs_requis?: number
          nom: string
          unite?: string
        }
        Update: {
          created_at?: string
          id?: string
          ligne_id?: string
          nb_operateurs_requis?: number
          nom?: string
          unite?: string
        }
        Relationships: []
      }
      postes_detergents: {
        Row: {
          created_at: string
          id: string
          nom: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          nom: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nom?: string
          updated_at?: string
        }
        Relationships: []
      }
      production_operateurs: {
        Row: {
          created_at: string
          date: string
          id: string
          operateur_id: string
          production_id: string
          unite: string
        }
        Insert: {
          created_at?: string
          date: string
          id?: string
          operateur_id: string
          production_id: string
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          id?: string
          operateur_id?: string
          production_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "production_operateurs_operateur_id_fkey"
            columns: ["operateur_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "production_operateurs_production_id_fkey"
            columns: ["production_id"]
            isOneToOne: false
            referencedRelation: "productions"
            referencedColumns: ["id"]
          },
        ]
      }
      productions: {
        Row: {
          created_at: string
          date: string
          detail_arrets: Json | null
          disponibilite: number
          equipe_id: string | null
          heure_debut: string
          heure_fin: string
          id: string
          ligne_id: string
          machine_id: string | null
          nb_nc: number
          operateur_id: string
          performance: number
          poste_id: string | null
          produit_id: string | null
          qte_produite: number
          qualite: number
          responsable_id: string | null
          temps_arret_total_minutes: number
          temps_ouverture_heures: number
          trs: number
          unite: string
        }
        Insert: {
          created_at?: string
          date?: string
          detail_arrets?: Json | null
          disponibilite?: number
          equipe_id?: string | null
          heure_debut: string
          heure_fin: string
          id?: string
          ligne_id: string
          machine_id?: string | null
          nb_nc?: number
          operateur_id: string
          performance?: number
          poste_id?: string | null
          produit_id?: string | null
          qte_produite?: number
          qualite?: number
          responsable_id?: string | null
          temps_arret_total_minutes?: number
          temps_ouverture_heures?: number
          trs?: number
          unite?: string
        }
        Update: {
          created_at?: string
          date?: string
          detail_arrets?: Json | null
          disponibilite?: number
          equipe_id?: string | null
          heure_debut?: string
          heure_fin?: string
          id?: string
          ligne_id?: string
          machine_id?: string | null
          nb_nc?: number
          operateur_id?: string
          performance?: number
          poste_id?: string | null
          produit_id?: string | null
          qte_produite?: number
          qualite?: number
          responsable_id?: string | null
          temps_arret_total_minutes?: number
          temps_ouverture_heures?: number
          trs?: number
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "productions_equipe_id_fkey"
            columns: ["equipe_id"]
            isOneToOne: false
            referencedRelation: "equipes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "productions_responsable_id_fkey"
            columns: ["responsable_id"]
            isOneToOne: false
            referencedRelation: "hr_employees"
            referencedColumns: ["id"]
          },
        ]
      }
      produits: {
        Row: {
          created_at: string
          description: string | null
          id: string
          nom: string
          reference: string | null
          unite: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          nom: string
          reference?: string | null
          unite?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          nom?: string
          reference?: string | null
          unite?: string
        }
        Relationships: []
      }
      produits_lignes: {
        Row: {
          id: string
          ligne_id: string
          produit_id: string
          unite: string
        }
        Insert: {
          id?: string
          ligne_id: string
          produit_id: string
          unite?: string
        }
        Update: {
          id?: string
          ligne_id?: string
          produit_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "produits_lignes_ligne_id_fkey"
            columns: ["ligne_id"]
            isOneToOne: false
            referencedRelation: "lignes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_lignes_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
        ]
      }
      produits_machines: {
        Row: {
          id: string
          machine_id: string
          produit_id: string
          unite: string
        }
        Insert: {
          id?: string
          machine_id: string
          produit_id: string
          unite?: string
        }
        Update: {
          id?: string
          machine_id?: string
          produit_id?: string
          unite?: string
        }
        Relationships: [
          {
            foreignKeyName: "produits_machines_machine_id_fkey"
            columns: ["machine_id"]
            isOneToOne: false
            referencedRelation: "machines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produits_machines_produit_id_fkey"
            columns: ["produit_id"]
            isOneToOne: false
            referencedRelation: "produits"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          unite: string
          user_id: string
        }
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          unite?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          unite?: string
          user_id?: string
        }
        Relationships: []
      }
      recurrence_nc: {
        Row: {
          action_planifiee: string | null
          cause: string | null
          created_at: string
          date_detection: string
          dates: string[]
          id: string
          ligne_equipe: string | null
          module: string
          nb_occurrences: number
          operateur_id: string
          operateur_nom: string
          poste_machine: string | null
          signature: string | null
          traite: boolean
        }
        Insert: {
          action_planifiee?: string | null
          cause?: string | null
          created_at?: string
          date_detection?: string
          dates?: string[]
          id?: string
          ligne_equipe?: string | null
          module: string
          nb_occurrences?: number
          operateur_id: string
          operateur_nom: string
          poste_machine?: string | null
          signature?: string | null
          traite?: boolean
        }
        Update: {
          action_planifiee?: string | null
          cause?: string | null
          created_at?: string
          date_detection?: string
          dates?: string[]
          id?: string
          ligne_equipe?: string | null
          module?: string
          nb_occurrences?: number
          operateur_id?: string
          operateur_nom?: string
          poste_machine?: string | null
          signature?: string | null
          traite?: boolean
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      recalc_production_trs: {
        Args: { p_production_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
