import { useState } from 'react';
import { Layers, CheckCircle2, Clock } from 'lucide-react';
import { useFetch, cx } from '../api';
import { Hero, Panel, Spinner, Tabs } from '../kit';

const TYPE: Record<string, string> = { vacancy: 'Vacature', news: 'Nieuws', elearning: 'E-learning', listing: 'Woning', faq: 'GEO-antwoord', explainer: 'Studio' };

export default function Templates() {
  const { data, loading } = useFetch<any[]>('/api/templates');
  const [tab, setTab] = useState('production');
  if (loading && !data) return <Spinner />;
  const list = data!.filter(t => t.status === tab);
  const count = (s: string) => data!.filter(t => t.status === s).length;
  return <>
    <Hero title="Templates" sub="Eén template per videotype. De director vult het datamodel uit de bron, de engine tekent elke frame. Nieuwe templates bouw je in Claude Code met de directieregels ernaast."
      stats={[{ icon: CheckCircle2, n: count('production'), label: 'In productie' }, { icon: Clock, n: count('planned'), label: 'Gepland' }, { icon: Layers, n: count('experiment'), label: 'Experimenten' }]} />
    <Tabs tabs={[{ key: 'production', label: 'In productie', n: count('production') }, { key: 'planned', label: 'Gepland', n: count('planned') }, { key: 'experiment', label: 'Experimenten', n: count('experiment') }]} value={tab} onChange={setTab} />
    <div className="grid gap-3 lg:grid-cols-2">{list.map((t, i) => <Panel key={t.id} className="flex flex-col gap-4 rise" style={{ animationDelay: `${i * 60}ms` }}>
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="text-[22px] leading-tight tracking-[-0.03em]">{t.label}</div><div className="mt-1 font-[family-name:var(--font-app-mono)] text-[12px] text-ink-3">{t.id}</div></div><span className={cx('chip', t.status === 'production' ? 'chip-good' : t.status === 'planned' ? 'chip-ink' : 'chip-amber')}>{TYPE[t.type] || t.type}</span></div>
      <div className="flex flex-wrap gap-1.5"><span className="chip no-dot chip-ink">{t.duration?.join('–')} s</span>{t.formats?.map((f: string) => <span key={f} className="chip no-dot chip-sky">{f}</span>)}<span className="chip no-dot chip-ink">{t.product === 'studio' ? 'Studio' : 'FAiCTORY'}</span></div>
      <p className="text-[14px] text-ink-2">{t.description}</p>
      <p className="text-[13px] text-ink-3"><span className="font-medium text-ink">Past bij:</span> {t.fit}</p>
      {t.schema?.story ? <ol className="mt-auto grid gap-1.5 rounded-3xl bg-white/70 p-4 text-[13px]">{t.schema.story.map((s: string, k: number) => { const [head, ...rest] = s.split(':'); return <li key={k} className="flex gap-3"><span className="w-5 shrink-0 font-[family-name:var(--font-app-mono)] text-[11.5px] text-sky">{k + 1}</span><span><span className="font-medium">{head}</span>{rest.length ? <span className="text-ink-3">:{rest.join(':')}</span> : null}</span></li>; })}</ol> : null}
    </Panel>)}</div>
  </>;
}
