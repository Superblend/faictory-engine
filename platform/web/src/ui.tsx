import { useEffect, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cx, statusOf } from './api';

export const Card = ({ children, className, glow }: { children: ReactNode; className?: string; glow?: boolean }) => <div className={cx('card p-5 md:p-6', glow && 'glow', className)}>{children}</div>;
export const Pill = ({ children, tone = 'sky', className }: { children: ReactNode; tone?: string; className?: string }) => <span className={cx('pill', tone !== 'sky' && `pill-${tone}`, className)}>{children}</span>;
export const StatusPill = ({ status }: { status: string }) => { const s = statusOf(status); return <Pill tone={s.tone}>{s.label}</Pill>; };
export const Mono = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx('mono', className)}>{children}</div>;

export const Button = ({ children, variant = 'primary', size, busy, className, ...p }: { children: ReactNode; variant?: 'primary' | 'sky' | 'ghost' | 'danger'; size?: 'sm'; busy?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) =>
  <button {...p} disabled={p.disabled || busy} className={cx('btn', `btn-${variant}`, size === 'sm' && 'btn-sm', className)}>{busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}{children}</button>;

export const Field = ({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) =>
  <label className={cx('block', className)}><div className="mb-1.5 flex items-baseline justify-between gap-3"><span className="text-[13.5px] font-medium text-white">{label}</span>{hint ? <span className="text-[12px] text-faint">{hint}</span> : null}</div>{children}</label>;

export const SectionTitle = ({ children, right, sub }: { children: ReactNode; right?: ReactNode; sub?: string }) =>
  <div className="mb-4 flex items-end justify-between gap-4"><div><h2 className="text-[20px]">{children}</h2>{sub ? <p className="mt-0.5 text-[13.5px] text-muted">{sub}</p> : null}</div>{right}</div>;

export const PageHeader = ({ title, sub, actions, kicker }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; kicker?: string }) =>
  <div className="mb-7 flex flex-wrap items-end justify-between gap-4 rise">
    <div>{kicker ? <Mono className="mb-2">{kicker}</Mono> : null}<h1 className="text-[28px] leading-[1.1] md:text-[34px]">{title}</h1>{sub ? <p className="mt-2 max-w-2xl text-[14.5px] text-muted">{sub}</p> : null}</div>
    {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
  </div>;

export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) =>
  <div className="card flex flex-col items-center justify-center gap-3 px-6 py-14 text-center"><div className="size-10 rounded-full bg-sky/15 ring-1 ring-sky/40" /><h3 className="text-[17px]">{title}</h3>{children ? <p className="max-w-md text-[14px] text-muted">{children}</p> : null}{action}</div>;

export const Loading = ({ label = 'Laden…' }: { label?: string }) => <div className="flex items-center gap-3 py-10 text-muted"><span className="size-4 animate-spin rounded-full border-2 border-sky border-t-transparent" />{label}</div>;
export const ErrorBox = ({ error }: { error: string | null }) => error ? <div className="rounded-xl bg-bad/10 px-4 py-3 text-[13.5px] text-bad ring-1 ring-bad/30">{error}</div> : null;

export const Stat = ({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) =>
  <div className="card px-5 py-4"><Mono>{label}</Mono><div className={cx('mt-1 font-head text-[30px] font-medium leading-none tracking-tight', tone === 'warn' ? 'text-warn' : tone === 'bad' ? 'text-bad' : tone === 'ok' ? 'text-ok' : 'text-white')}>{value}</div></div>;

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; }; }, [open, onClose]);
  if (!open) return null;
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-bg/80 p-0 backdrop-blur-sm md:items-center md:p-6" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <div className={cx('card-2 max-h-[92vh] w-full overflow-y-auto rounded-b-none bg-bg-2 p-6 md:rounded-b-[22px] rise', wide ? 'md:max-w-3xl' : 'md:max-w-xl')} role="dialog" aria-modal="true" aria-label={title}>
      <div className="mb-5 flex items-center justify-between"><h3 className="text-[19px]">{title}</h3><button onClick={onClose} aria-label="Sluiten" className="grid size-9 place-items-center rounded-full hover:bg-white/10"><X size={18} /></button></div>
      {children}
    </div>
  </div>;
}

export function Stepper({ steps, at, done }: { steps: { key: string; label: string }[]; at: number; done?: boolean }) {
  return <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
    {steps.map((s, i) => <li key={s.key} className="min-w-0">
      <div className={cx('h-1 rounded-full transition-colors duration-500', done || i < at ? 'bg-sky-2' : i === at ? 'bg-sky' : 'bg-white/10')} />
      <div className={cx('mt-1.5 truncate text-[11.5px] leading-tight', i === at && !done ? 'font-semibold text-white' : i < at || done ? 'text-text' : 'text-faint')}>{s.label}</div>
    </li>)}
  </ol>;
}

export const Avatar = ({ name, size = 32 }: { name?: string; size?: number }) => {
  const ini = (name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  return <span className="grid shrink-0 place-items-center rounded-full font-head text-[12px] font-semibold text-white" style={{ width: size, height: size, background: 'radial-gradient(circle at 30% 25%, #7CD3F7, #179ED9 45%, #0B4F6E)', fontSize: size * .36 }}>{ini}</span>;
};

export const Tabs = ({ tabs, value, onChange }: { tabs: { key: string; label: string; n?: number }[]; value: string; onChange: (k: string) => void }) =>
  <div className="mb-5 flex flex-wrap gap-1 rounded-full bg-white/[0.04] p-1 hair w-fit">{tabs.map(t => <button key={t.key} onClick={() => onChange(t.key)} className={cx('h-9 rounded-full px-4 text-[13.5px] font-medium transition-colors', value === t.key ? 'bg-white text-bg' : 'text-muted hover:text-white')}>{t.label}{t.n != null ? <span className={cx('ml-2 rounded-full px-1.5 text-[11px]', value === t.key ? 'bg-bg/10' : 'bg-white/10')}>{t.n}</span> : null}</button>)}</div>;

export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t); }, [msg]);
  const el = msg ? <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-white px-5 py-2.5 text-[13.5px] font-medium text-bg shadow-2xl rise">{msg}</div> : null;
  return { toast: setMsg, el };
}

export const Logo = ({ light = true, sub = true }: { light?: boolean; sub?: boolean }) =>
  <span className="flex items-center gap-2.5"><span className="grid size-8 place-items-center rounded-[10px] bg-sky font-head text-[12px] font-semibold text-white">EVA</span>{sub ? <span className={cx('font-head text-[14px] font-medium tracking-tight', light ? 'text-white' : 'text-bg')}>Studio</span> : null}</span>;

export const HERO_VIDEO = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20261029_081741_5bb7328e-baac-44d2-8520-0d62c9eeddcc.mp4';
export const VideoBg = ({ opacity = .55, className }: { opacity?: number; className?: string }) =>
  <div className={cx('pointer-events-none absolute inset-0 overflow-hidden', className)} aria-hidden>
    <video autoPlay muted loop playsInline className="h-full w-full object-cover" style={{ opacity }} src={HERO_VIDEO} />
    <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,23,32,.25),rgba(2,23,32,.75)_70%,#021720)]" />
    <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_20%,rgba(23,158,217,.22),transparent_70%)]" />
  </div>;
