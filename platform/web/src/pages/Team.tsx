// People of an org (agency or client): members, roles, open invites.
import { useState, type FormEvent } from 'react';
import { Copy, Trash2, UserPlus, Users, Mail, ShieldCheck } from 'lucide-react';
import { api, useFetch, fmtDate, cx } from '../api';
import { Avatar, Btn, Err, Field, Hero, Modal, Panel, Spinner, useToast } from '../kit';
import { useMe } from '../main';

const ROLE_LABEL: Record<string, string> = { owner: 'Eigenaar', admin: 'Admin', producer: 'Producer', viewer: 'Kijker', client_admin: 'Beheerder', client_approver: 'Goedkeurder', client_viewer: 'Kijker' };
export const ROLE_HELP: Record<string, string> = { owner: 'alles, inclusief team en budget', admin: 'alles behalve eigenaarschap', producer: 'produceert, fixt en keurt goed', viewer: 'alleen kijken', client_admin: 'keurt goed, beheert merk en mensen', client_approver: 'keurt video’s en stappen goed', client_viewer: 'alleen kijken' };

export function TeamPanel({ orgId, kind }: { orgId: string; kind: 'agency' | 'client' }) {
  const { me } = useMe(); const { data, loading, reload } = useFetch<any>(`/api/orgs/${orgId}`);
  const [open, setOpen] = useState(false); const [f, setF] = useState({ email: '', role: kind === 'agency' ? 'producer' : 'client_approver' }); const [err, setErr] = useState<string | null>(null); const [link, setLink] = useState<string | null>(null);
  const { toast, el } = useToast();
  const roles = kind === 'agency' ? ['owner', 'admin', 'producer', 'viewer'] : ['client_admin', 'client_approver', 'client_viewer'];
  const invite = async (e: FormEvent) => { e.preventDefault(); setErr(null); try { const r = await api.post(`/api/orgs/${orgId}/invite`, f); setLink(r.url); reload(); } catch (e: any) { setErr(e.message); } };
  const setRole = async (id: string, role: string) => { try { await api.patch(`/api/users/${id}`, { role }); reload(); toast('Rol aangepast'); } catch (e: any) { toast(e.message); } };
  const remove = async (id: string) => { if (!confirm('Dit account verwijderen?')) return; try { await api.del(`/api/users/${id}`); reload(); } catch (e: any) { toast(e.message); } };
  if (loading && !data) return <Spinner />;
  const canInvite = me.can?.invite && (me.can.agency || me.org!.id === orgId);
  return <>
    <div className="grid gap-3 lg:grid-cols-3">
      <Panel className="p-0 lg:col-span-2">
        <div className="flex items-center justify-between px-6 pb-3 pt-5"><h3 className="text-[18px]">Mensen <span className="text-ink-3">{data.users.length}</span></h3>{canInvite ? <Btn sm onClick={() => { setOpen(true); setLink(null); setErr(null); }}><UserPlus size={14} /> Uitnodigen</Btn> : null}</div>
        <ul>{data.users.map((u: any) => <li key={u.id} className="flex flex-wrap items-center gap-3 border-t border-edge px-6 py-3.5">
          <Avatar name={u.name} size={38} /><div className="min-w-0 flex-1"><div className="truncate text-[14.5px] font-medium">{u.name} {u.id === me.user!.id ? <span className="font-normal text-ink-3">· jij</span> : null}</div><div className="truncate text-[12.5px] text-ink-3">{u.email} · {u.last_seen ? `actief ${fmtDate(u.last_seen)}` : 'nog niet ingelogd'}</div></div>
          {canInvite && u.id !== me.user!.id ? <select className="inp h-9 w-auto rounded-full text-[13px]" value={u.role} onChange={e => setRole(u.id, e.target.value)}>{roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select> : <span className="chip no-dot chip-ink">{ROLE_LABEL[u.role]}</span>}
          {canInvite && u.id !== me.user!.id ? <button onClick={() => remove(u.id)} aria-label="Verwijder" className="b b-light b-icon b-sm text-ink-3 hover:text-rose"><Trash2 size={14} /></button> : null}</li>)}</ul>
      </Panel>
      <div className="space-y-3">
        <div className="panel-dark p-5"><div className="mb-3 flex items-baseline justify-between"><h3 className="text-[18px]">Open uitnodigingen</h3><span className="text-white/45">{data.invites.length}</span></div>
          {data.invites.length ? data.invites.map((i: any) => <div key={i.token} className="flex items-center gap-3 border-b border-white/[0.06] py-2.5 last:border-0"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10 text-white/60"><Mail size={13} /></span><span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] text-white">{i.email}</span><span className="block text-[12px] text-white/40">{ROLE_LABEL[i.role]}</span></span>
            <button onClick={() => { navigator.clipboard.writeText(i.url); toast('Link gekopieerd'); }} className="b b-glass b-icon b-sm" aria-label="Kopieer link"><Copy size={13} /></button>{canInvite ? <button onClick={async () => { await api.del(`/api/invites/${i.token}`); reload(); }} className="b b-glass b-icon b-sm" aria-label="Intrekken"><Trash2 size={13} /></button> : null}</div>)
            : <p className="text-[13px] text-white/45">Geen open uitnodigingen.</p>}</div>
        <Panel><div className="mb-3 flex items-center gap-2"><ShieldCheck size={16} className="text-sky" /><h3 className="text-[16px]">Rollen</h3></div><ul className="space-y-2.5 text-[13px]">{roles.map(r => <li key={r}><span className="font-medium">{ROLE_LABEL[r]}</span> <span className="text-ink-3">· {ROLE_HELP[r]}</span></li>)}</ul><p className="mt-3 text-[12px] text-ink-3">Niemand geeft een rol boven zijn eigen rol.</p></Panel>
      </div>
    </div>
    <Modal open={open} onClose={() => setOpen(false)} title={link ? 'Uitnodiging klaar' : 'Iemand uitnodigen'}>
      {link ? <div className="space-y-4"><p className="text-[14px] text-ink-2">Stuur deze link naar <b className="text-ink">{f.email}</b>:</p><div className="flex items-center gap-2 rounded-2xl bg-white p-2 pl-4 shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]"><span className="min-w-0 flex-1 truncate font-[family-name:var(--font-app-mono)] text-[12.5px]">{link}</span><Btn sm v="light" onClick={() => { navigator.clipboard.writeText(link); toast('Gekopieerd'); }}><Copy size={14} /> Kopieer</Btn></div><div className="flex justify-end"><Btn onClick={() => setOpen(false)}>Klaar</Btn></div></div>
        : <form onSubmit={invite} className="space-y-4"><Field label="E-mail"><input className="inp" type="email" required autoFocus value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></Field>
          <div><div className="mb-1.5 text-[13.5px] font-medium">Rol</div><div className="grid gap-2">{roles.map(r => <button type="button" key={r} onClick={() => setF({ ...f, role: r })} className={cx('flex items-center justify-between rounded-2xl px-4 py-3 text-left', f.role === r ? 'bg-ink text-white' : 'bg-white shadow-[inset_0_0_0_1px_rgba(14,26,32,.08)]')}><span className="text-[14px] font-medium">{ROLE_LABEL[r]}</span><span className={cx('text-[12.5px]', f.role === r ? 'text-white/60' : 'text-ink-3')}>{ROLE_HELP[r]}</span></button>)}</div></div>
          <Err error={err} /><div className="flex justify-end gap-2"><Btn type="button" v="light" onClick={() => setOpen(false)}>Annuleer</Btn><Btn type="submit">Uitnodiging maken</Btn></div></form>}
    </Modal>
    {el}
  </>;
}

export default function Team() {
  const { me } = useMe(); const { data } = useFetch<any>(`/api/orgs/${me.org!.id}`);
  return <><Hero title="Team" sub="Wie bij EVA wat mag. Producers maken en fixen, admins beheren klanten en mensen."
    stats={[{ icon: Users, n: data?.users?.length ?? '–', label: 'Mensen' }, { icon: Mail, n: data?.invites?.length ?? '–', label: 'Uitnodigingen' }, { icon: ShieldCheck, n: 4, label: 'Rollen' }]} />
    <TeamPanel orgId={me.org!.id} kind="agency" /></>;
}
