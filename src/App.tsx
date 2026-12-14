import { useEffect } from 'react';
import { go, useRoute } from './lib/router';
import { useAuth } from './lib/auth';
import { Shell } from './components/Shell';
import { CustomCursor } from './components/CustomCursor';
import { PageSwitcher } from './components/PageSwitcher';
import { Mark } from './components/Backdrop';
import Entry from './pages/Entry';
import { Dashboard } from './pages/Dashboard';
import { SheetPage } from './pages/Sheet';
import { Placeholder } from './pages/Placeholder';
import { ProjectsPage } from './pages/Projects';
import { MasterListing } from './pages/MasterListing';
import { ResidenceViewer } from './pages/ResidenceViewer';
import { ResidencesDirectory } from './pages/ResidencesDirectory';
import { AddUnit } from './pages/AddUnit';
import { PersonalTracker } from './pages/PersonalTracker';
import { LogHistory } from './pages/LogHistory';
import { WorkBoard } from './pages/WorkBoard';


export default function App() {
  const route = useRoute();
  const { user, loading } = useAuth();
  const isEntry = route === '/' || route === '/login' || route === '/signup';

  useEffect(() => {
    if (loading) return;
    if (!user && !isEntry) go('/login');
    if (user && (route === '/login' || route === '/signup')) go('/home');
  }, [loading, user, route, isEntry]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-dark">
        <span className="animate-pulse"><Mark /></span>
      </div>
    );
  }

  let body;
  if (isEntry) body = <Entry />;
  else if (!user) body = null;
  else {
    const residenceMatch = route.match(/^\/residences\/([^/]+)$/);
    const residenceKey = residenceMatch ? decodeURIComponent(residenceMatch[1]) : '';

    const page =
      route === '/home' ? <Dashboard /> :
      route === '/master-listing' ? <MasterListing /> :
      route === '/add-unit' ? <AddUnit /> :
      route === '/residences' ? <ResidencesDirectory /> :
      residenceMatch ? <ResidenceViewer key={residenceKey} residenceKey={residenceKey} /> :
      route === '/projects' ? <ProjectsPage /> :
      route.startsWith('/sheet') ? <SheetPage /> :
      route === '/personal-tracker' ? <PersonalTracker /> :
      route === '/log-history' ? <LogHistory /> :
      route === '/WorkBoard' ? <WorkBoard /> :
      <Placeholder route={route} />;

    body = <Shell route={route}>{page}</Shell>;
  }

  return (
    <>
      <CustomCursor />
      {body}
      <PageSwitcher route={route} />
    </>
  );
}
