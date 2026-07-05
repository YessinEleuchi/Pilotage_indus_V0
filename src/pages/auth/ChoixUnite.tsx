import { useNavigate } from 'react-router-dom';
import { Factory, Wind } from 'lucide-react';
import jmalLogo from '@/assets/jmal-logo.png';
import jmalPlastLogo from '@/assets/jmal-plast-logo.png';

export default function ChoixUnite() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-6">
      <h1 className="text-3xl font-bold text-foreground mb-2" style={{ fontFamily: "'Playfair Display', serif" }}>
        Bienvenue
      </h1>
      <p className="text-muted-foreground mb-10">Sélectionnez votre unité de production</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 w-full max-w-2xl">
        {/* Détergents */}
        <button
          onClick={() => navigate('/login')}
          className="group relative flex flex-col items-center gap-4 p-8 rounded-2xl border-2 border-transparent bg-white shadow-md hover:shadow-xl hover:border-red-500 transition-all duration-200"
        >
          <div className="h-20 w-20 rounded-2xl bg-red-50 flex items-center justify-center group-hover:bg-red-100 transition-colors">
            <img src={jmalLogo} alt="JMAL" className="h-14 w-auto" />
          </div>
          <div className="text-center">
            <h2 className="text-lg font-bold text-foreground">Unité Détergents</h2>
            <p className="text-sm text-muted-foreground mt-1">Lignes de production détergents</p>
          </div>
          <div className="absolute top-3 right-3 h-3 w-3 rounded-full bg-red-500" />
        </button>

        {/* Soufflage */}
        <button
          onClick={() => navigate('/soufflage/login')}
          className="group relative flex flex-col items-center gap-4 p-8 rounded-2xl border-2 border-transparent bg-white shadow-md hover:shadow-xl hover:border-blue-500 transition-all duration-200"
        >
          <div className="h-20 w-20 rounded-2xl bg-blue-50 flex items-center justify-center group-hover:bg-blue-100 transition-colors">
            <img src={jmalPlastLogo} alt="JMAL Plast" className="h-14 w-auto" />
          </div>
          <div className="text-center">
            <h2 className="text-lg font-bold text-foreground">Unité Soufflage</h2>
            <p className="text-sm text-muted-foreground mt-1">Machines de soufflage plastique</p>
          </div>
          <div className="absolute top-3 right-3 h-3 w-3 rounded-full bg-blue-500" />
        </button>
      </div>

      <p className="text-xs text-muted-foreground mt-10">JMAL Group — Système de gestion de production</p>
    </div>
  );
}
