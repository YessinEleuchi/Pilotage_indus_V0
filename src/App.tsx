import { useEffect } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/contexts/AuthContext";
import { UniteProvider } from "@/contexts/UniteContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useHRStore } from "@/store/hrStore";
import LoginPage from "@/pages/auth/LoginPage";
import ChoixUnite from "@/pages/auth/ChoixUnite";

// Shared pages
import Cartographie from "./pages/Cartographie";
import Employes from "./pages/Employes";
import FichesDePoste from "./pages/FichesDePoste";
import EvaluationPage from "./pages/Evaluation";
import TableauDeBord from "./pages/TableauDeBord";
import MoteurIA from "./pages/MoteurIA";
import Polyvalence from "./pages/Polyvalence";
import MatricePolyvalence from "./pages/polyvalence/MatricePolyvalence";


import NotFound from "./pages/NotFound";
import LignesProduction from "./pages/production/LignesProduction";
import MachinesPage from "./pages/production/MachinesPage";
import ProduitsPage from "./pages/production/ProduitsPage";
import DeclarationNC from "./pages/production/DeclarationNC";
import DeclarerArret from "./pages/production/DeclarerArret";
import HistoriqueArrets from "./pages/production/HistoriqueArrets";
import SaisieProduction from "./pages/production/SaisieProduction";
import DashboardTRS from "./pages/production/DashboardTRS";
import DashboardTRSSoufflage from "./pages/production/DashboardTRSSoufflage";

import HistoriqueNCOperateur from "./pages/production/HistoriqueNCOperateur";
import DeclarationNCOperateur from "./pages/production/DeclarationNCOperateur";
import DashboardNCOperateur from "./pages/production/DashboardNCOperateur";
import PolyvalenceAffectation from "./pages/production/PolyvalenceAffectation";
import PostesPage from "./pages/production/PostesPage";

import ControleQualitePage from "./pages/production/ControleQualitePage";
import ControleConditionnementPage from "./pages/production/ControleConditionnementPage";
import SuiviConditionnementPage from "./pages/production/SuiviConditionnementPage";
import MaintenancePage from "./pages/maintenance/MaintenancePage";
import MaintenanceCalendrierPage from "./pages/maintenance/MaintenanceCalendrierPage";
import PlanifierFormation from "./pages/formations/PlanifierFormation";
import SuiviFormations from "./pages/formations/SuiviFormations";
import FournisseursPage from "./pages/fournisseurs/FournisseursPage";
import DirectionPage from "./pages/DirectionPage";
import DirectionDashboardDetergents from "./pages/DirectionDashboardDetergents";
import DirectionSoufflage from "./pages/DirectionSoufflage";

import ComparaisonAvantApresSoufflage from "./pages/ComparaisonAvantApresSoufflage";
import FormationsSoufflage from "./pages/formations/FormationsSoufflage";



import DeclarationAT from "./pages/at/DeclarationAT";
import AnalyseAT from "./pages/at/AnalyseAT";
import DashboardAT from "./pages/at/DashboardAT";
import ControleQualiteSoufflagePage from "./pages/production/ControleQualiteSoufflagePage";
import EquipesPage from "./pages/production/EquipesPage";
import HistoriqueCQSoufflagePage from "./pages/production/HistoriqueCQSoufflagePage";
import HistoriqueAT from "./pages/at/HistoriqueAT";
import DashboardNCOperateurSoufflage from "./pages/production/DashboardNCOperateurSoufflage";
import DeclarationNCOperateurSoufflage from "./pages/production/DeclarationNCOperateurSoufflage";
import ConfigurationAlertesNC from "./pages/alertes/ConfigurationAlertesNC";




const queryClient = new QueryClient();

// Wrapper to provide unite context for a route group
function DetergentsRoutes() {
  const fetchAll = useHRStore(s => s.fetchAll);
  useEffect(() => { fetchAll('detergents'); }, [fetchAll]);
  return (
    <ProtectedRoute requiredUnite="detergents">
      <UniteProvider unite="detergents">
        <Routes>
          <Route path="/" element={<Cartographie />} />
          <Route path="/employes" element={<Employes />} />
          <Route path="/fiches" element={<FichesDePoste />} />
          <Route path="/evaluation" element={<EvaluationPage />} />
          <Route path="/polyvalence" element={<Polyvalence />} />
          <Route path="/polyvalence/matrice" element={<MatricePolyvalence />} />
          
          <Route path="/dashboard" element={<TableauDeBord />} />
          <Route path="/ia" element={<MoteurIA />} />
          <Route path="/direction" element={<DirectionDashboardDetergents />} />
          <Route path="/direction-nc" element={<DirectionPage />} />
          
          
          <Route path="/production/lignes" element={<LignesProduction />} />
          <Route path="/production/machines" element={<MachinesPage />} />
          <Route path="/production/produits" element={<ProduitsPage />} />
          <Route path="/production/nc" element={<DeclarationNC />} />
          <Route path="/production/declarer-arret" element={<DeclarerArret />} />
          <Route path="/production/historique-arrets" element={<HistoriqueArrets />} />
          <Route path="/production/saisie" element={<SaisieProduction />} />
          <Route path="/production/dashboard" element={<DashboardTRS />} />
          
          <Route path="/production/nc-operateur" element={<DeclarationNCOperateur />} />
          <Route path="/production/historique-nc-operateur" element={<HistoriqueNCOperateur />} />
          <Route path="/production/dashboard-nc-operateur" element={<DashboardNCOperateur />} />
          <Route path="/production/polyvalence-affectation" element={<PolyvalenceAffectation />} />
          <Route path="/production/matrice-polyvalence-auto" element={<PolyvalenceAffectation />} />
          <Route path="/production/meilleure-affectation" element={<PolyvalenceAffectation />} />
          <Route path="/production/postes" element={<PostesPage />} />
          <Route path="/production/controle-qualite" element={<ControleQualitePage />} />
          <Route path="/production/controle-conditionnement" element={<ControleConditionnementPage />} />
          <Route path="/production/suivi-conditionnement" element={<SuiviConditionnementPage />} />
          <Route path="/maintenance" element={<MaintenancePage />} />
          <Route path="/maintenance/calendrier" element={<MaintenanceCalendrierPage />} />
          <Route path="/formations/planifier" element={<PlanifierFormation />} />
          <Route path="/formations/suivi" element={<SuiviFormations />} />
          <Route path="/fournisseurs" element={<FournisseursPage />} />
          <Route path="/at/declaration" element={<DeclarationAT />} />
          <Route path="/at/historique" element={<HistoriqueAT />} />
          <Route path="/at/analyse" element={<AnalyseAT />} />
          <Route path="/at/dashboard" element={<DashboardAT />} />
          <Route path="/configuration/alertes-nc" element={<ConfigurationAlertesNC />} />
          
          <Route path="*" element={<NotFound />} />
        </Routes>
      </UniteProvider>
    </ProtectedRoute>
  );
}

function SoufflageRoutes() {
  const fetchAll = useHRStore(s => s.fetchAll);
  useEffect(() => { fetchAll('soufflage'); }, [fetchAll]);
  return (
    <ProtectedRoute requiredUnite="soufflage">
      <UniteProvider unite="soufflage">
        <Routes>
          <Route path="/" element={<Cartographie />} />
          <Route path="/employes" element={<Employes />} />
          <Route path="/fiches" element={<FichesDePoste />} />
          <Route path="/evaluation" element={<EvaluationPage />} />
          <Route path="/polyvalence" element={<Polyvalence />} />
          
          <Route path="/dashboard" element={<TableauDeBord />} />
          <Route path="/ia" element={<MoteurIA />} />
          <Route path="/direction" element={<DirectionSoufflage />} />
          
          <Route path="/production/equipes" element={<EquipesPage />} />
          <Route path="/production/machines" element={<MachinesPage />} />
          <Route path="/production/produits" element={<ProduitsPage />} />
          <Route path="/production/nc" element={<DeclarationNC />} />
          <Route path="/production/declarer-arret" element={<DeclarerArret />} />
          <Route path="/production/historique-arrets" element={<HistoriqueArrets />} />
          <Route path="/production/saisie" element={<SaisieProduction />} />
          <Route path="/production/dashboard" element={<DashboardTRSSoufflage />} />
          
          <Route path="/production/polyvalence-affectation" element={<PolyvalenceAffectation />} />
          <Route path="/production/matrice-polyvalence-auto" element={<PolyvalenceAffectation />} />
          <Route path="/production/matrice-polyvalence-soufflage" element={<PolyvalenceAffectation />} />
          <Route path="/production/dashboard-nc-operateur" element={<DashboardNCOperateurSoufflage />} />
          <Route path="/production/nc-operateur" element={<DeclarationNCOperateurSoufflage />} />
          <Route path="/production/historique-nc" element={<HistoriqueNCOperateur />} />
          <Route path="/comparaison-avant-apres" element={<ComparaisonAvantApresSoufflage />} />
          <Route path="/formations" element={<FormationsSoufflage />} />
          <Route path="/production/meilleure-affectation" element={<PolyvalenceAffectation />} />
          <Route path="/production/cq-soufflage" element={<ControleQualiteSoufflagePage />} />
          <Route path="/production/historique-cq-soufflage" element={<HistoriqueCQSoufflagePage />} />
          <Route path="/maintenance" element={<MaintenancePage />} />
          <Route path="/maintenance/calendrier" element={<MaintenanceCalendrierPage />} />
          <Route path="/formations/planifier" element={<PlanifierFormation />} />
          <Route path="/formations/suivi" element={<SuiviFormations />} />
          <Route path="/fournisseurs" element={<FournisseursPage />} />
          <Route path="/at/declaration" element={<DeclarationAT />} />
          <Route path="/at/historique" element={<HistoriqueAT />} />
          <Route path="/at/analyse" element={<AnalyseAT />} />
          <Route path="/at/dashboard" element={<DashboardAT />} />
          <Route path="/configuration/alertes-nc" element={<ConfigurationAlertesNC />} />
          
          <Route path="*" element={<NotFound />} />
        </Routes>
      </UniteProvider>
    </ProtectedRoute>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Auth routes */}
            <Route path="/choix" element={<ChoixUnite />} />
            <Route path="/login" element={<LoginPage unite="detergents" />} />
            <Route path="/soufflage/login" element={<LoginPage unite="soufflage" />} />

            {/* Soufflage portal */}
            <Route path="/soufflage/*" element={<SoufflageRoutes />} />

            {/* Détergents portal (default) */}
            <Route path="/*" element={<DetergentsRoutes />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
