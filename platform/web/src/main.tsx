import React, { createContext, useContext } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import './index.css';
import { useFetch, type Me } from './api';
import { Loading } from './ui';
import Landing from './pages/Landing';
import { Login, Invite } from './pages/Auth';
import Onboarding from './pages/Onboarding';
import AppShell from './pages/AppShell';
import AgencyOverview from './pages/AgencyOverview';
import Clients from './pages/Clients';
import Team from './pages/Team';
import ClientHome from './pages/ClientHome';
import VideoPage from './pages/VideoPage';
import ProjectPage from './pages/ProjectPage';
import Templates from './pages/Templates';
import Feedback from './pages/Feedback';

const MeCtx = createContext<{ me: Me; reload: () => void }>(null as any);
export const useMe = () => useContext(MeCtx);

function Gate({ children }: { children: React.ReactNode }) {
  const { me } = useMe(); const loc = useLocation();
  if (!me.user) return <Navigate to={`/login?to=${encodeURIComponent(loc.pathname)}`} replace />;
  const org = me.org!;
  // a client who has not finished onboarding lands in the wizard, except when they ask for it explicitly
  if (org.kind === 'client' && !['confirmed', 'kickoff', 'context'].includes(org.onboarding_status) && !loc.pathname.startsWith('/onboarding')) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function Root() {
  const { data: me, reload } = useFetch<Me>('/api/me');
  if (!me) return <div className="grid min-h-screen place-items-center bg-bg"><Loading /></div>;
  return <MeCtx.Provider value={{ me, reload }}>
    <Routes>
      <Route path="/" element={me.user ? <Navigate to="/app" replace /> : <Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/invite/:token" element={<Invite />} />
      <Route path="/onboarding" element={<Gate><Onboarding /></Gate>} />
      <Route path="/app" element={<Gate><AppShell /></Gate>}>
        <Route index element={me.org?.kind === 'agency' ? <AgencyOverview /> : <Navigate to={`/app/c/${me.org?.slug}`} replace />} />
        <Route path="clients" element={<Clients />} />
        <Route path="team" element={<Team />} />
        <Route path="templates" element={<Templates />} />
        <Route path="feedback" element={<Feedback />} />
        <Route path="c/:slug" element={<ClientHome />} />
        <Route path="c/:slug/:tab" element={<ClientHome />} />
        <Route path="videos/:id" element={<VideoPage />} />
        <Route path="projects/:id" element={<ProjectPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </MeCtx.Provider>;
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><Root /></BrowserRouter></React.StrictMode>);
