import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth, Unite } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LogIn, UserPlus } from 'lucide-react';
import jmalLogo from '@/assets/jmal-logo.png';
import jmalPlastLogo from '@/assets/jmal-plast-logo.png';

interface LoginPageProps {
  unite: Unite;
}

const config: Record<Unite, { title: string; subtitle: string; logo: string; bgClass: string; btnClass: string; accentColor: string }> = {
  detergents: {
    title: 'JMAL — Unité Détergents',
    subtitle: 'Optimisation des lignes de production',
    logo: jmalLogo,
    bgClass: 'from-red-600 to-red-800',
    btnClass: 'bg-red-600 hover:bg-red-700',
    accentColor: 'text-red-600',
  },
  soufflage: {
    title: 'JMAL Plast — Unité Soufflage',
    subtitle: '',
    logo: jmalPlastLogo,
    bgClass: 'from-blue-600 to-blue-800',
    btnClass: 'bg-blue-600 hover:bg-blue-700',
    accentColor: 'text-blue-600',
  },
};

export default function LoginPage({ unite }: LoginPageProps) {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);

  const cfg = config[unite];
  const redirectPath = unite === 'soufflage' ? '/soufflage' : '/';

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const { error } = await signIn(email, password, unite);
    setLoading(false);
    if (error) { setError(error); return; }
    navigate(redirectPath, { replace: true });
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 6) { setError('Le mot de passe doit contenir au moins 6 caractères'); return; }
    setLoading(true);
    const { error } = await signUp(email, password, unite, displayName);
    setLoading(false);
    if (error) { setError(error); return; }
    setSignupSuccess(true);
  };

  return (
    <div className="min-h-screen flex">
      {/* Left panel - branding */}
      <div className={`hidden lg:flex lg:w-1/2 bg-gradient-to-br ${cfg.bgClass} items-center justify-center p-12`}>
        <div className="text-center text-white space-y-6">
          <img src={cfg.logo} alt={cfg.title} className="h-24 mx-auto" />
          <h1 className="text-3xl font-bold">{cfg.title}</h1>
          {cfg.subtitle && <p className="text-white/80 text-lg">{cfg.subtitle}</p>}
        </div>
      </div>

      {/* Right panel - form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <img src={cfg.logo} alt={cfg.title} className="h-16 mx-auto mb-4 lg:hidden" />
            <CardTitle className={`text-xl ${cfg.accentColor}`}>{cfg.title}</CardTitle>
            <CardDescription>Connectez-vous pour accéder à votre espace</CardDescription>
          </CardHeader>
          <CardContent>
            {signupSuccess ? (
              <div className="text-center space-y-4">
                <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-green-800">
                  <p className="font-medium">Compte créé avec succès !</p>
                  <p className="text-sm mt-1">Vous pouvez maintenant vous connecter.</p>
                </div>
                <Button onClick={() => { setSignupSuccess(false); setTab('login'); }} className={cfg.btnClass + ' w-full text-white'}>
                  Se connecter
                </Button>
              </div>
            ) : (
              <Tabs value={tab} onValueChange={v => { setTab(v as any); setError(''); }}>
                <TabsList className="grid w-full grid-cols-2 mb-4">
                  <TabsTrigger value="login"><LogIn className="h-4 w-4 mr-2" />Connexion</TabsTrigger>
                  <TabsTrigger value="signup"><UserPlus className="h-4 w-4 mr-2" />Inscription</TabsTrigger>
                </TabsList>

                {error && (
                  <div className="p-3 mb-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</div>
                )}

                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
                    <div><Label>Mot de passe</Label><Input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></div>
                    <Button type="submit" disabled={loading} className={cfg.btnClass + ' w-full text-white'}>
                      {loading ? 'Connexion...' : 'Se connecter'}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="signup">
                  <form onSubmit={handleSignup} className="space-y-4">
                    <div><Label>Nom complet</Label><Input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Votre nom complet" /></div>
                    <div><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></div>
                    <div><Label>Mot de passe</Label><Input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} /></div>
                    <Button type="submit" disabled={loading} className={cfg.btnClass + ' w-full text-white'}>
                      {loading ? 'Inscription...' : "S'inscrire"}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            )}
          </CardContent>
        </Card>
        <Link to="/choix" className="mt-4 text-sm text-muted-foreground hover:text-foreground transition-colors">
          ← Changer d'unité
        </Link>
      </div>
    </div>
  );
}
