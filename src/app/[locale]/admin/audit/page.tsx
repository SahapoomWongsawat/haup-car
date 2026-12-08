import { getTranslations, setRequestLocale } from 'next-intl/server';
import { requirePermission } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { formatDateTime } from '@/lib/utils/datetime';
import { PageHeading } from '@/components/layout/page-heading';
import { inputClass } from '@/components/forms/field';
import { Button } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one=(v:string|string[]|undefined)=>Array.isArray(v)?v[0]??'':v??'';
export default async function AdminAuditPage({params,searchParams}:Props){
 const {locale}=await params;setRequestLocale(locale);await requirePermission('audit.view',locale,`/${locale}/admin/audit`);
 const [t,sp,supabase]=await Promise.all([getTranslations({locale,namespace:'adminAudit'}),searchParams,createClient()]);
 const action=one(sp.action).slice(0,80),entity=one(sp.entity).slice(0,80);
 let query=supabase.from('admin_activity_logs').select('id,user_id,role_key,action,entity_type,entity_id,reason,created_at').order('created_at',{ascending:false}).limit(100);
 if(action)query=query.ilike('action',`%${action.replace(/[%_,]/g,'')}%`);if(entity)query=query.ilike('entity_type',`%${entity.replace(/[%_,]/g,'')}%`);
 const {data,error}=await query;
 return <main className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')}/><form method="get" className="flex flex-wrap items-end gap-3 rounded-card bg-surface p-4 shadow-soft"><div><label htmlFor="audit-action" className="mb-1 block text-xs font-semibold">{t('action')}</label><input id="audit-action" name="action" defaultValue={action} maxLength={80} className={inputClass}/></div><div><label htmlFor="audit-entity" className="mb-1 block text-xs font-semibold">{t('entity')}</label><input id="audit-entity" name="entity" defaultValue={entity} maxLength={80} className={inputClass}/></div><Button type="submit">{t('filter')}</Button></form>
 {error?<p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 font-semibold text-red-900">{t('loadError')}</p>:!data?.length?<p className="rounded-xl bg-surface p-5">{t('empty')}</p>:<section className="space-y-3">{data.map(row=><article key={row.id} className="rounded-card bg-surface p-4 shadow-soft"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-brand-primary">{row.action}</h2><time className="text-sm text-ink/70">{formatDateTime(row.created_at)}</time></div><dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2"><div><dt className="text-ink/60">{t('actor')}</dt><dd className="break-all">{row.role_key ?? '—'} · {row.user_id ?? '—'}</dd></div><div><dt className="text-ink/60">{t('entity')}</dt><dd className="break-all">{row.entity_type} · {row.entity_id}</dd></div>{row.reason?<div className="sm:col-span-2"><dt className="text-ink/60">{t('reason')}</dt><dd className="break-words">{row.reason}</dd></div>:null}</dl></article>)}</section>}</main>
}
