import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { OnboardingModal } from '../onboarding/OnboardingModal';
import { OfflineIndicator } from '../ui/OfflineIndicator';
import { PreviewModeBanner } from '../ui/PreviewModeBanner';
import { Header } from './Header';
import { MobileBottomNav } from './MobileBottomNav';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Sidebar
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          onOpenMobileMenu={() => setMobileOpen(true)}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebarCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />
        <PreviewModeBanner />

        <main className="flex-1 px-4 py-6 pb-20 sm:px-6 md:pb-8 lg:px-8">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      <MobileBottomNav />
      <OfflineIndicator />
      <OnboardingModal />
    </div>
  );
}
