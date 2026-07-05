import { ReactNode } from 'react';
import { AppSidebar } from './AppSidebar';

interface LayoutProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}

export function Layout({ title, subtitle, action, children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <div className="lg:pl-60">
        <header className="sticky top-0 z-30 bg-background/80 backdrop-blur-xl border-b border-border px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="pl-10 lg:pl-0">
              <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            <div className="flex items-center gap-2 pr-14">
              {action}
            </div>
          </div>
        </header>
        <main className="p-6 fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
