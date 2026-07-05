import { Navigate } from 'react-router-dom';
import { useAuth, Unite } from '@/contexts/AuthContext';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredUnite: Unite;
}

export function ProtectedRoute({ children, requiredUnite }: ProtectedRouteProps) {
  const { user, unite, loading } = useAuth();

  // Show spinner while auth is loading OR while unite hasn't been resolved yet
  if (loading || (user && !unite)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/choix" replace />;
  }

  if (unite !== requiredUnite) {
    return <Navigate to={unite === 'soufflage' ? '/soufflage/login' : '/login'} replace />;
  }

  return <>{children}</>;
}
