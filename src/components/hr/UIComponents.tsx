import { cn } from '@/lib/utils';

export function LevelSquares({ level, maxLevel = 5, colorByLevel = false }: { level: number; maxLevel?: number; colorByLevel?: boolean }) {
  const color = colorByLevel
    ? ['bg-destructive', 'bg-warning', 'bg-info', 'bg-success', 'bg-primary'][level - 1] || 'bg-muted'
    : 'bg-primary';

  return (
    <div className="flex gap-1">
      {Array.from({ length: maxLevel }).map((_, i) => (
        <div
          key={i}
          className={cn(
            "w-3 h-3 rounded-sm transition-colors",
            i < level ? color : "bg-muted/50"
          )}
        />
      ))}
    </div>
  );
}

export function Avatar({ firstName, lastName, size = 'md' }: { firstName: string; lastName: string; size?: 'sm' | 'md' | 'lg' }) {
  const initials = `${firstName[0]}${lastName[0]}`.toUpperCase();
  const hash = (firstName + lastName).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const colors = ['bg-primary', 'bg-info', 'bg-success', 'bg-warning', 'bg-destructive'];
  const bg = colors[hash % colors.length];
  const sizes = { sm: 'w-7 h-7 text-[10px]', md: 'w-9 h-9 text-xs', lg: 'w-12 h-12 text-sm' };

  return (
    <div className={cn(bg, sizes[size], "rounded-full flex items-center justify-center font-semibold text-foreground shrink-0")}>
      {initials}
    </div>
  );
}

export function Badge({ children, variant = 'default', className }: { children: React.ReactNode; variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'violet'; className?: string }) {
  const variants = {
    default: 'bg-muted text-muted-foreground',
    success: 'bg-success/15 text-success',
    warning: 'bg-warning/15 text-warning',
    danger: 'bg-destructive/15 text-destructive',
    info: 'bg-info/15 text-info',
    violet: 'bg-primary/15 text-primary',
  };
  return (
    <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium", variants[variant], className)}>
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, description }: { icon: React.ComponentType<{ className?: string }>; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center mb-4">
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="text-sm font-medium mb-1">{title}</h3>
      <p className="text-xs text-muted-foreground max-w-xs">{description}</p>
    </div>
  );
}

export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) return <Badge>Non évalué</Badge>;
  const variant = score >= 80 ? 'success' : score >= 60 ? 'warning' : 'danger';
  return <Badge variant={variant}>{score.toFixed(1)}%</Badge>;
}
