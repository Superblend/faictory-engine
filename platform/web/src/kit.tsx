// Light app kit for the logged-in pages (agency + client). Layout language from MotionSites "Modern HR Dashboard":
// pill navigation, big quiet greeting with stat numbers, proportional segment bar, soft glass cards, one dark panel for "to do".
import { useEffect, useState, type ReactNode } from 'react';
import { X, Film } from 'lucide-react';
import { cx } from './api';

export const STATUS_UI: Record<string, { label: string; tone: string; client?: string }> = {
  queued: { label: 'In de wachtrij', tone: 'ink' }, directing: { label: 'Script wordt geschreven', tone: 'violet' }, rendering: { label: 'Wordt gemaakt', tone: 'violet' }, qa: { label: 'Kwaliteitscheck', tone: 'violet' },
  review: { label: 'Klaar voor review', tone: 'amber', client: 'Wacht op jou' }, changes: { label: 'Wijziging gevraagd', tone: 'amber' }, needs_look: { label: 'Heeft een blik nodig', tone: 'rose', client: 'EVA kijkt mee' }, failed: { label: 'Mislukt', tone: 'rose', client: 'EVA kijkt mee' },
  approved: { label: 'Goedgekeurd', tone: 'good' }, delivered: { label: 'Opgeleverd', tone: 'good' },
  brief: { label: 'Briefing', tone: 'ink' }, concept: { label: 'Concept klaar', tone: 'amber', client: 'Concept wacht op jou' }, scripting: { label: 'Script wordt geschreven', tone: 'violet' }, script_review: { label: 'Script klaar', tone: 'amber', client: 'Script wacht op jou' },
  beating: { label: 'Beat sheet wordt gemaakt', tone: 'violet' }, beats: { label: 'Beat sheet bij EVA', tone: 'violet' }, storyboard_review: { label: 'Storyboard klaar', tone: 'amber', client: 'Storyboard wacht op jou' }, production: { label: 'In productie', tone: 'violet' },
};
export const Status = ({ s, client }: { s: string; client?: boolean }) => { const u = STATUS_UI[s] || { label: s, tone: 'ink' }; return <span className={`chip chip-${u.tone}`}>{client && u.client ? u.client : u.label}</span>; };
export const isBusy = (s: string) => ['queued', 'directing', 'rendering', 'qa'].includes(s);

export const Panel = ({ children, className, as: As = 'div', ...p }: { children: ReactNode; className?: string; as?: any } & Record<string, any>) => <As {...p} className={cx('panel p-5 md:p-6', className)}>{children}</As>;
export const Label = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('label', className)}>{children}</div>;

export const Btn = ({ children, v = 'dark', sm, icon, busy, className, ...p }: { children?: ReactNode; v?: 'dark' | 'sky' | 'light' | 'white' | 'glass' | 'danger'; sm?: boolean; icon?: boolean; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) =>
  <button {...p} disabled={p.disabled || busy} className={cx('b', `b-${v}`, sm && 'b-sm', icon && 'b-icon', className)}>{busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}{children}</button>;

export const Field = ({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) =>
  <label className={cx('block', className)}><div className="mb-1.5 flex items-baseline justify-between gap-3"><span className="text-[13.5px] font-medium text-ink">{label}</span>{hint ? <span className="text-[12px] text-ink-3">{hint}</span> : null}</div>{children}</label>;

export const Err = ({ error }: { error: string | null }) => error ? <div className="rounded-2xl bg-[#FBEAE6] px-4 py-3 text-[13.5px] text-rose">{error}</div> : null;
export const Spinner = ({ label = 'Laden…' }: { label?: string }) => <div className="flex items-center gap-3 py-16 text-ink-3"><span className="size-4 animate-spin rounded-full border-2 border-sky border-t-transparent" />{label}</div>;

export const Empty = ({ title, children, action, icon }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) =>
  <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"><div className="grid size-12 place-items-center rounded-2xl bg-sky-soft text-sky">{icon || <Film size={20} />}</div><h3 className="text-[17px]">{title}</h3>{children ? <p className="max-w-md text-[14px] text-ink-3">{children}</p> : null}{action}</div>;

// big greeting row: title left (+ optional segment bar), stats right
export function Hero({ kicker, title, sub, stats, bar, actions }: { kicker?: ReactNode; title: ReactNode; sub?: ReactNode; stats?: { icon: any; n: ReactNode; label: string; tone?: string }[]; bar?: ReactNode; actions?: ReactNode }) {
  return <section className="mb-5 flex flex-col gap-6 rise lg:flex-row lg:items-end lg:justify-between lg:gap-10">
    <div className="min-w-0 lg:flex-[3]">
      {kicker ? <div className="mb-3 flex flex-wrap items-center gap-2">{kicker}</div> : null}
      <h1 className="text-[34px] leading-[1.05] sm:text-[44px] lg:text-[52px]">{title}</h1>
      {sub ? <p className="mt-3 max-w-2xl text-[15px] text-ink-2">{sub}</p> : null}
      {actions ? <div className="mt-5 flex flex-wrap gap-2">{actions}</div> : null}
      {bar ? <div className="mt-6">{bar}</div> : null}
    </div>
    {stats?.length ? <div className="grid grid-cols-3 gap-4 lg:flex-[2] lg:gap-6">{stats.map(s => <div key={s.label} className="min-w-0">
      <span className="mb-2 inline-grid size-7 place-items-center rounded-lg bg-ink/[0.06] text-ink-3"><s.icon size={14} /></span>
      <div className={cx('text-[34px] leading-none tracking-[-0.04em] sm:text-[44px] lg:text-[52px]', s.tone === 'amber' ? 'text-amber' : s.tone === 'rose' ? 'text-rose' : s.tone === 'sky' ? 'text-sky' : 'text-ink')}>{s.n}</div>
      <div className="mt-1.5 truncate text-[12.5px] text-ink-2">{s.label}</div>
    </div>)}</div> : null}
  </section>;
}

// proportional segment bar with labels above (dark / sky / hatched / outline)
export function SegmentBar({ parts }: { parts: { label: string; n: number; kind: 'dark' | 'sky' | 'hatch' | 'outline' | 'rose' }[] }) {
  const total = parts.reduce((s, p) => s + p.n, 0);
  const shown = total ? parts.filter(p => p.n > 0) : parts.map(p => ({ ...p, n: 1 }));
  return <div className="flex w-full gap-1.5">{shown.map(p => <div key={p.label} className="min-w-[64px]" style={{ flex: p.n }}>
    <div className="mb-1.5 truncate text-[12px] text-ink-2">{p.label}</div>
    <div className={cx('flex h-10 items-center rounded-full px-3.5 text-[13px] font-medium', p.kind === 'dark' ? 'bg-ink text-white' : p.kind === 'sky' ? 'bg-sky text-white' : p.kind === 'rose' ? 'bg-rose text-white' : p.kind === 'hatch' ? 'hatch text-ink-2' : 'bg-white/60 text-ink shadow-[inset_0_0_0_1px_rgba(14,26,32,.14)]')}>{total ? p.n : '—'}</div>
  </div>)}</div>;
}

// score ring with ticks (MotionSites "Focus timer")
export function Ring({ value, size = 150, label, sub, color = '#179ED9' }: { value: number; size?: number; label: ReactNode; sub?: string; color?: string }) {
  const r = size * .38, c = size / 2, C = 2 * Math.PI * r, p = Math.max(0, Math.min(1, value));
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${Math.round(p * 100)}%`}>
    {[...Array(60)].map((_, i) => { const a = i / 60 * Math.PI * 2 - Math.PI / 2; if (i / 60 < p) return null; return <line key={i} x1={c + Math.cos(a) * (r - 4)} y1={c + Math.sin(a) * (r - 4)} x2={c + Math.cos(a) * (r + 4)} y2={c + Math.sin(a) * (r + 4)} stroke="#B7C0C4" strokeWidth={1.2} strokeLinecap="round" />; })}
    <circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={size * .065} strokeLinecap="round" strokeDasharray={`${C * p} ${C}`} transform={`rotate(-90 ${c} ${c})`} style={{ transition: 'stroke-dasharray .8s cubic-bezier(.16,1,.3,1)' }} />
    <text x={c} y={c + (sub ? -2 : 6)} textAnchor="middle" fontSize={size * .17} fill="#0E1A20" fontFamily="Geist" letterSpacing="-1">{label}</text>
    {sub ? <text x={c} y={c + size * .13} textAnchor="middle" fontSize={size * .075} fill="#7D8B92" fontFamily="Geist">{sub}</text> : null}
  </svg>;
}

// poster card with blurred info bar at the bottom (MotionSites "Profile Photo Card")
export function PosterCard({ src, title, sub, right, className, aspect = 'aspect-video', progress, children }: { src?: string | null; title: ReactNode; sub?: ReactNode; right?: ReactNode; className?: string; aspect?: string; progress?: number | null; children?: ReactNode }) {
  return <div className={cx('group relative overflow-hidden rounded-[28px] bg-[#DCE3E6] shadow-[0_2px_20px_rgba(14,26,32,.10)]', aspect, className)}>
    {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(.16,1,.3,1)] group-hover:scale-[1.04]" /> : <div className="absolute inset-0 grid place-items-center text-ink-3"><Film size={26} /></div>}
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%]" style={{ backdropFilter: 'blur(18px) saturate(140%)', WebkitBackdropFilter: 'blur(18px) saturate(140%)', maskImage: 'linear-gradient(to top, black 40%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to top, black 40%, transparent 100%)', background: 'linear-gradient(to top, rgba(8,18,24,.55) 0%, transparent 100%)' }} />
    {progress != null ? <div className="absolute inset-x-0 top-0 h-1 bg-black/10"><div className="h-full bg-sky transition-all duration-1000" style={{ width: `${Math.max(4, progress * 100)}%` }} /></div> : null}
    {children}
    <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-3 px-3 py-2">
      <div className="min-w-0"><div className="line-clamp-2 text-[14.5px] font-medium leading-snug text-white">{title}</div>{sub ? <div className="mt-0.5 truncate text-[12px] text-white/75">{sub}</div> : null}</div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  </div>;
}
export const GlassTag = ({ children }: { children: ReactNode }) => <span className="inline-flex h-7 items-center rounded-full px-3 text-[12px] font-medium text-white" style={{ boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.4)', background: 'rgba(255,255,255,.1)' }}>{children}</span>;

export function Tabs({ tabs, value, onChange }: { tabs: { key: string; label: string; n?: number }[]; value: string; onChange: (k: string) => void }) {
  return <div className="mb-6 max-w-full overflow-x-auto"><div className="inline-flex gap-1 rounded-full bg-white/60 p-1 shadow-[0_1px_2px_rgba(14,26,32,.04),inset_0_0_0_1px_rgba(14,26,32,.06)]">
    {tabs.map(t => <button key={t.key} onClick={() => onChange(t.key)} className={cx('navpill', value === t.key && 'active')}>{t.label}{t.n ? <span className={cx('rounded-full px-1.5 text-[11px]', value === t.key ? 'bg-white/20' : 'bg-ink/[0.07]')}>{t.n}</span> : null}</button>)}
  </div></div>;
}

// header (title, close, optional toolbar) stays put while the body scrolls: the negative margin + padding pair keeps it in
// place at rest and lets it cover the dialog's top padding when stuck, so nothing shows through above it
export function Modal({ open, onClose, title, children, wide, xl, toolbar }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean; xl?: boolean; toolbar?: ReactNode }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, [open, onClose]);
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 backdrop-blur-sm md:items-center md:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className={cx('max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-[#FAFAF8] p-6 shadow-2xl md:rounded-[28px] md:p-7 rise', xl ? 'md:max-w-6xl' : wide ? 'md:max-w-3xl' : 'md:max-w-xl')} role="dialog" aria-modal="true" aria-label={title}>
      <div className="sticky -top-6 z-20 -mx-6 -mt-6 mb-4 bg-[#FAFAF8]/95 px-6 pb-3 pt-6 backdrop-blur md:-top-7 md:-mx-7 md:-mt-7 md:px-7 md:pt-7">
        <div className="flex items-center justify-between gap-4"><h3 className="text-[22px]">{title}</h3><button onClick={onClose} aria-label="Sluiten" className="b b-light b-icon b-sm"><X size={16} /></button></div>
        {toolbar ? <div className="mt-3">{toolbar}</div> : null}
      </div>
      {children}
    </div>
  </div>;
}

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); }, [msg]);
  const el = msg ? <div className="fixed bottom-6 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-[13.5px] font-medium text-white shadow-2xl rise">{msg}</div> : null;
  return { toast: setMsg, el };
}

export const Avatar = ({ name, size = 32, ring }: { name?: string; size?: number; ring?: boolean }) => {
  const ini = (name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const hue = [...(name || '?')].reduce((s, ch) => s + ch.charCodeAt(0), 0) % 4;
  const bg = ['#0E1A20', '#179ED9', '#3A4A52', '#0B6E9C'][hue];
  return <span className={cx('grid shrink-0 place-items-center rounded-full font-medium text-white', ring && 'ring-2 ring-white')} style={{ width: size, height: size, background: bg, fontSize: size * .36 }}>{ini}</span>;
};

// client logo when the brand file has one, otherwise initials (we never fake a logo)
export function ClientMark({ c, size = 40 }: { c: any; size?: number }) {
  const hasLogo = !!(c.brandFile?.logo || c.brand?.logoFile);
  if (!hasLogo) return <span className="grid shrink-0 place-items-center rounded-2xl bg-ink text-[13px] font-medium text-white" style={{ width: size, height: size }}>{String(c.name || '?').split(/\s+/).map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()}</span>;
  return <span className="grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]" style={{ width: size, height: size }}><img src={`/api/orgs/${c.id}/logo`} alt="" className="max-h-full max-w-full object-contain" /></span>;
}

// mini bar chart (div bars), highlight the last bar
export function Bars({ data, height = 140, labels }: { data: number[]; height?: number; labels?: string[] }) {
  const max = Math.max(1, ...data);
  return <div>
    <div className="flex items-end gap-1.5" style={{ height }}>{data.map((n, i) => <div key={i} className="group relative flex-1">
      <div className={cx('w-full rounded-[7px] transition-all duration-700', i === data.length - 1 ? 'bg-sky' : n ? 'bg-ink' : 'bg-ink/10')} style={{ height: Math.max(6, (n / max) * height) }} />
      {n ? <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 rounded-full bg-ink px-2 py-0.5 text-[11px] text-white opacity-0 transition-opacity group-hover:opacity-100">{n}</span> : null}
    </div>)}</div>
    {labels ? <div className="mt-2 flex gap-1.5">{labels.map((l, i) => <div key={i} className="flex-1 text-center text-[10.5px] text-ink-3">{l}</div>)}</div> : null}
  </div>;
}

export function Stages({ steps, at, done }: { steps: string[]; at: number; done?: boolean }) {
  return <div className="flex gap-1">{steps.map((s, i) => <div key={s} className="min-w-0 flex-1">
    <div className={cx('h-1.5 rounded-full transition-colors duration-500', done || i < at ? 'bg-ink' : i === at ? 'bg-sky' : 'bg-ink/10')} />
    <div className={cx('mt-1.5 truncate text-[11.5px]', i === at && !done ? 'font-medium text-ink' : i < at || done ? 'text-ink-2' : 'text-ink-3')}>{s}</div>
  </div>)}</div>;
}

export const BG = () => <svg className="pointer-events-none fixed inset-0 -z-0 h-full w-full" viewBox="0 0 1280 832" preserveAspectRatio="xMidYMid slice" aria-hidden>
  <rect width="1280" height="832" fill="#EFEEEA" />
  <defs><filter id="bgblur" x="-727" y="-383" width="2603" height="1976" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="220" /></filter></defs>
  <path d="M904 404C942.8 189.6 1234.83 123.333 1376 117V1093.5H-227V792.5C-161.5 706.167 0.5 556.6 124.5 649C248.5 741.4 473.833 727.5 571 709C665.833 696.667 865.2 618.4 904 404Z" fill="#9FD8F2" filter="url(#bgblur)" opacity=".85" />
  <circle cx="160" cy="80" r="160" fill="#F6E3C8" filter="url(#bgblur)" opacity=".7" />
</svg>;
