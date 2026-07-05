import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Map, Users, FileText, ClipboardCheck, LayoutDashboard, Brain, Menu, X, Grid3X3, Factory, Cog, Package, ShieldAlert, Clock, ClipboardList, BarChart3, FileSearch, Shield, Wrench, GraduationCap, Calendar, Truck, PieChart, Plus, Building2, AlertTriangle, LogOut, Target, TrendingUp, Bell, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useUnite } from '@/contexts/UniteContext';

import jmalLogo from '@/assets/jmal-logo.png';
import jmalPlastLogo from '@/assets/jmal-plast-logo.png';

const detergentsNav = [
  {
    label: 'ORGANISATION',
    items: [
      { to: '/', icon: Map, label: 'Cartographie process' },
      { to: '/employes', icon: Users, label: 'Annuaire employés' },
    ],
  },
  {
    label: 'COMPÉTENCES',
    items: [
      { to: '/fiches', icon: FileText, label: 'Fiches de poste' },
      { to: '/evaluation', icon: ClipboardCheck, label: 'Évaluations' },
      { to: '/polyvalence', icon: Grid3X3, label: 'Matrice de compétences' },
      { to: '/polyvalence/matrice', icon: Grid3X3, label: 'Matrice de polyvalence' },
      
      
      
    ],
  },
  {
    label: 'DIRECTION',
    items: [
      { to: '/direction', icon: Building2, label: 'Pilotage Direction' },
      
    ],
  },
  {
    label: 'PRODUCTION & GÉNÉRAL',
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Tableau de bord principal' },
      { to: '/production/lignes', icon: Factory, label: 'Lignes' },
      { to: '/production/postes', icon: Cog, label: 'Postes' },
      { to: '/production/produits', icon: Package, label: 'Produits' },
      { to: '/production/nc', icon: ShieldAlert, label: 'Déclaration de non conformité' },
      { to: '/production/historique-nc-operateur', icon: ClipboardList, label: 'Historique des NC' },
      
      { to: '/production/dashboard-nc-operateur', icon: BarChart3, label: 'Tableau de bord des non-conformités par opérateur' },
      
      { to: '/configuration/alertes-nc', icon: Settings, label: 'Configuration alertes NC' },
    ],
  },
  {
    label: 'SUITE PRODUCTION',
    items: [
      { to: '/production/polyvalence-affectation', icon: Grid3X3, label: 'Affectation optimale' },
      { to: '/production/declarer-arret', icon: Clock, label: 'Déclarer un arrêt' },
      { to: '/production/historique-arrets', icon: Clock, label: 'Historique des arrêts' },
      { to: '/production/saisie', icon: ClipboardList, label: 'Saisie de production' },
      { to: '/production/dashboard', icon: BarChart3, label: 'Suivi du TRS' },
      
    ],
  },
  {
    label: 'ACHATS',
    items: [
      { to: '/fournisseurs', icon: Truck, label: 'Fournisseurs' },
    ],
  },
];

const soufflageNav = [
  {
    label: 'ORGANISATION',
    items: [
      { to: '/soufflage/', icon: Map, label: 'Cartographie process' },
      { to: '/soufflage/employes', icon: Users, label: 'Annuaire employés' },
    ],
  },
  {
    label: 'COMPÉTENCES',
    items: [
      { to: '/soufflage/fiches', icon: FileText, label: 'Fiches de poste' },
      { to: '/soufflage/evaluation', icon: ClipboardCheck, label: 'Évaluations' },
      { to: '/soufflage/polyvalence', icon: Grid3X3, label: 'Matrice de compétences' },
      
    ],
  },
  {
    label: 'DIRECTION',
    items: [
      { to: '/soufflage/direction', icon: Building2, label: 'Pilotage Direction' },
      { to: '/soufflage/comparaison-avant-apres', icon: TrendingUp, label: 'Comparaison avant/après' },
      { to: '/soufflage/formations', icon: GraduationCap, label: 'Formations' },
    ],
  },
  {
    label: 'PRODUCTION & GÉNÉRAL',
    items: [
      { to: '/soufflage/dashboard', icon: LayoutDashboard, label: 'Tableau de bord principal' },
      { to: '/soufflage/production/equipes', icon: Users, label: 'Équipes (Shifts)' },
      { to: '/soufflage/production/machines', icon: Cog, label: 'Machines' },
      { to: '/soufflage/production/produits', icon: Package, label: 'Produits' },
      { to: '/soufflage/production/nc', icon: ShieldAlert, label: 'Déclaration de non conformité' },
      { to: '/soufflage/production/historique-nc', icon: ClipboardList, label: 'Historique des NC' },
      
      { to: '/soufflage/production/dashboard-nc-operateur', icon: BarChart3, label: 'Tableau de bord des non-conformités par opérateur' },
      
      { to: '/soufflage/configuration/alertes-nc', icon: Settings, label: 'Configuration alertes NC' },
    ],
  },
  {
    label: 'SUITE PRODUCTION',
    items: [
      { to: '/soufflage/production/polyvalence-affectation', icon: Grid3X3, label: 'Affectation optimale' },
      { to: '/soufflage/production/declarer-arret', icon: Clock, label: 'Déclarer un arrêt' },
      { to: '/soufflage/production/historique-arrets', icon: Clock, label: 'Historique des arrêts' },
      { to: '/soufflage/production/saisie', icon: ClipboardList, label: 'Saisie de production' },
      { to: '/soufflage/production/dashboard', icon: BarChart3, label: 'Suivi du TRS' },
      
    ],
  },
  {
    label: 'ACHATS',
    items: [
      { to: '/soufflage/fournisseurs', icon: Truck, label: 'Fournisseurs' },
    ],
  },
];

export function AppSidebar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();

  // Detect unite from context, fallback to URL
  let currentUnite: 'detergents' | 'soufflage' = 'detergents';
  try {
    const uniteCtx = useUnite();
    currentUnite = uniteCtx.unite;
  } catch {
    currentUnite = location.pathname.startsWith('/soufflage') ? 'soufflage' : 'detergents';
  }

  const isSoufflage = currentUnite === 'soufflage';
  const navSections = isSoufflage ? soufflageNav : detergentsNav;
  const logo = isSoufflage ? jmalPlastLogo : jmalLogo;
  const appName = isSoufflage ? 'OptiPlast' : 'JMAL';
  const appDesc = isSoufflage ? 'Unité Soufflage' : 'Unité Détergents';

  const handleSignOut = async () => {
    await signOut();
    navigate(isSoufflage ? '/soufflage/login' : '/login', { replace: true });
  };

  const sidebarBg = isSoufflage
    ? 'bg-blue-700'
    : 'bg-sidebar';
  const sidebarBorder = isSoufflage
    ? 'border-blue-600'
    : 'border-sidebar-border';
  const activeClass = isSoufflage
    ? 'bg-blue-600 text-white font-medium'
    : 'bg-sidebar-accent text-sidebar-foreground font-medium';
  const hoverClass = isSoufflage
    ? 'text-white/80 hover:text-white hover:bg-blue-600/50'
    : 'text-sidebar-foreground/80 hover:text-sidebar-foreground hover:bg-sidebar-accent/50';

  const sidebar = (
    <aside className={cn(
      "fixed top-0 left-0 h-screen w-60 border-r z-50 flex flex-col",
      "transition-transform duration-200",
      sidebarBg, sidebarBorder,
      mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
    )}>
      <div className="p-5 pb-2 flex items-center gap-3">
        <img src={logo} alt={appName} className="h-10 w-auto" />
        <div>
          <h1 className="text-base font-semibold tracking-tight text-white">{appName}</h1>
          <p className="text-[10px] text-white/70 mt-0.5">{appDesc}</p>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
        {navSections.map((section) => (
          <div key={section.label}>
            <p className="uppercase text-[10px] font-medium tracking-widest text-white/50 px-3 mb-2">{section.label}</p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors duration-150",
                      active ? activeClass : hoverClass
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t" style={{ borderColor: isSoufflage ? 'rgba(255,255,255,0.15)' : undefined }}>
        <button onClick={handleSignOut} className="flex items-center gap-2 text-white/70 hover:text-white text-sm w-full">
          <LogOut className="h-4 w-4" />
          <span>Déconnexion</span>
        </button>
        
        <div className="flex items-center gap-1.5 mt-2">
          <Brain className="h-3 w-3 text-white/50" />
          <p className="text-[10px] text-white/50">{appName} — Performance</p>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <button
        onClick={() => setMobileOpen(!mobileOpen)}
        className="fixed top-4 left-4 z-[60] p-2 rounded-lg bg-card border border-border lg:hidden"
      >
        {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>
      {mobileOpen && (
        <div className="fixed inset-0 bg-background/80 z-40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}
      {sidebar}
    </>
  );
}
