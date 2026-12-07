// App frame: logo pill left, pill navigation + to-do bell + engine status + profile right (MotionSites "Modern HR Dashboard" navbar).
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, Link } from 'react-router-dom';
import { Bell, LogOut, Menu, X, Cpu, Check } from 'lucide-react';
import { api, cx, useFetch } from '../api';
import { Avatar, BG } from '../kit';
import { useMe } from '../main';

export default function AppShell() {
  const { me, reload } = useMe(); const nav = useNavigate(); const loc = useLocation();
  const agency = me.org!.kind === 'agency'; const slug = me.org!.slug;
  const items: [string, string, boolean][] = agency
    ? [['/app', 'Overzicht', true], ['/app/clients', 'Klanten', false], ['/app/templates', 'Templates', false], ...(me.can?.feedback ? [['/app/feedback', 'Feedback', false] as [string, string, boolean]] : []), ['/app/team', 'Team', false]]
    : [[`/app/c/${slug}`, 'Overzicht', true], [`/app/c/${slug}/videos`, 'Video’s', false], [`/app/c/${slug}/projects`, 'Studio', false], [`/app/c/${slug}/sources`, 'Bronnen', false], [`/app/c/${slug}/brand`, 'Merk', false], [`/app/c/${slug}/people`, 'Mensen', false]];
  const [menu, setMenu] = useState(false); const [prof, setProf] = useState(false); const [bell, setBell] = useState(false);
  useEffect(() => { setMenu(false); setProf(false); setBell(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);
  const logout = async () => { await api.post('/api/auth/logout'); reload(); nav('/'); };
  // to-do count for the bell: agency = needs a look + waiting; client = waiting on them
  const { data: todo } = useFetch<any>(agency ? '/api/agency/overview' : `/api/orgs/${me.org!.id}/videos`, [], 10000);
  const todoItems: { to: string; title: string; sub: string }[] = agency
    ? [...(todo?.queue || []).map((v: any) => ({ to: `/app/videos/${v.id}`, title: v.title, sub: `${v.client} · heeft een blik nodig` })), ...(todo?.projects || []).filter((p: any) => ['beats', 'needs_look'].includes(p.status)).map((p: any) => ({ to: `/app/projects/${p.id}`, title: p.title, sub: `${p.client} · jouw stap` }))]
    : (Array.isArray(todo) ? todo : []).filter((v: any) => v.status === 'review').map((v: any) => ({ to: `/app/videos/${v.id}`, title: v.title, sub: 'wacht op jouw oordeel' }));
  const sys = me.system;
  const pop = 'absolute right-0 top-[calc(100%+8px)] z-40 w-[300px] rounded-3xl bg-white/90 p-2 shadow-[0_20px_60px_-12px_rgba(14,26,32,.25)] backdrop-blur-xl rise';
  return <div className="app relative">
    <BG />
    <div className="relative z-10 mx-auto max-w-[1400px] px-4 pb-16 pt-5 sm:px-6 lg:px-8">
      <header className="relative mb-8 flex items-center justify-between gap-3">
        <Link to="/app" className="flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.14)]">
          <span className="grid size-8 place-items-center rounded-full bg-ink text-[11px] font-semibold tracking-tight text-white">EVA</span>
          <span className="text-[15px] font-medium">{agency ? 'Studio' : me.org!.name}</span>
        </Link>
        <div className="flex items-center gap-2">
          <nav className="hidden items-center gap-1 rounded-full bg-white/60 p-1 shadow-[0_1px_2px_rgba(14,26,32,.04),inset_0_0_0_1px_rgba(14,26,32,.06)] lg:flex">
            {items.map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('navpill', isActive && 'active')}>{label}</NavLink>)}
          </nav>
          {agency ? <div className="relative hidden sm:block" title="Engine op deze machine">
            <span className="flex h-11 items-center gap-2 rounded-full bg-white/60 px-4 text-[13px] shadow-[inset_0_0_0_1px_rgba(14,26,32,.06)]"><Cpu size={14} className="text-ink-3" />
              <span className={cx('size-1.5 rounded-full', ['python', 'remote'].includes(sys.render) ? 'bg-good' : 'bg-amber')} />{sys.render === 'remote' ? 'Render-workers' : sys.render === 'python' ? 'Volledige render' : 'Alleen stills'}
              <span className={cx('ml-1 size-1.5 rounded-full', sys.director === 'claude' ? 'bg-good' : 'bg-amber')} />{sys.director === 'claude' ? 'Claude' : 'Mock-director'}</span>
          </div> : null}
          <div className="relative">
            <button onClick={() => { setBell(!bell); setProf(false); }} aria-label="Te doen" className="relative grid size-11 place-items-center rounded-full bg-white/60 shadow-[inset_0_0_0_1px_rgba(14,26,32,.06)] hover:bg-white/90"><Bell size={16} />{todoItems.length ? <span className="absolute right-2 top-2 grid min-w-4 place-items-center rounded-full bg-sky px-1 text-[10px] font-semibold leading-4 text-white">{todoItems.length}</span> : null}</button>
            {bell ? <div className={pop}><div className="px-3 pb-1 pt-2 label">Te doen</div>{todoItems.length ? todoItems.slice(0, 8).map((t, i) => <Link key={i} to={t.to} className="block rounded-2xl px-3 py-2.5 hover:bg-ink/[0.04]"><div className="truncate text-[14px] font-medium">{t.title}</div><div className="truncate text-[12.5px] text-ink-3">{t.sub}</div></Link>) : <div className="flex items-center gap-2 px-3 py-4 text-[13.5px] text-ink-3"><Check size={15} className="text-good" /> Niets dat op je wacht</div>}</div> : null}
          </div>
          <div className="relative">
            <button onClick={() => { setProf(!prof); setBell(false); }} aria-label="Profiel" className="rounded-full"><Avatar name={me.user!.name} size={44} ring /></button>
            {prof ? <div className={pop}><div className="px-3 py-2.5"><div className="truncate text-[14px] font-medium">{me.user!.name}</div><div className="truncate text-[12.5px] text-ink-3">{me.user!.email} · {me.org!.name}</div></div><button onClick={logout} className="flex w-full items-center gap-2 rounded-2xl px-3 py-2.5 text-[14px] hover:bg-ink/[0.04]"><LogOut size={15} /> Uitloggen</button></div> : null}
          </div>
          <button onClick={() => setMenu(!menu)} aria-label="Menu" className="grid size-11 place-items-center rounded-full bg-white/60 shadow-[inset_0_0_0_1px_rgba(14,26,32,.06)] lg:hidden">{menu ? <X size={16} /> : <Menu size={16} />}</button>
        </div>
        {menu ? <nav className="absolute inset-x-0 top-[calc(100%+8px)] z-40 flex flex-wrap gap-1 rounded-3xl bg-white/90 p-2 shadow-xl backdrop-blur-xl lg:hidden rise">{items.map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('navpill', isActive && 'active')}>{label}</NavLink>)}</nav> : null}
      </header>
      <main className="min-w-0"><Outlet /></main>
    </div>
  </div>;
}
