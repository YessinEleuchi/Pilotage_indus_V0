import { AppSidebar } from '@/components/AppSidebar';
import { Wrench } from 'lucide-react';
import { MaintenanceCalendar } from '@/components/MaintenanceCalendar';

export default function MaintenanceCalendrierPage() {
  return (
    <div className="min-h-screen bg-background">
      <AppSidebar />
      <main className="lg:ml-60 p-6">
        <div className="flex items-center gap-3 mb-6">
          <Wrench className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">Calendrier Maintenance</h1>
        </div>
        <MaintenanceCalendar />
      </main>
    </div>
  );
}
