'use client';

import { useState } from 'react';
import { PageTransition, Card, CardContent, Button, BadgeTag, Input, Modal } from '@/components/ui';
import { useApi, useTr } from '@/hooks/useApi';
import { apiClient, ApiError } from '@/lib/apiClient';
import { useNotificationStore } from '@/stores/notifications.store';
import { useUser } from '@/hooks/useUser';

const ROLES = ['admin', 'priest', 'instructor', 'parent', 'student'] as const;
const ROLE_LABEL: Record<string, [string, string]> = {
  admin: ['أمين الخدمة', 'Admin'],
  priest: ['كاهن', 'Priest'],
  instructor: ['خادم', 'Servant'],
  parent: ['ولي أمر', 'Parent'],
  student: ['مخدوم', 'Student'],
};

const EMPTY = { username: '', firstName: '', lastName: '', email: '', phone: '', role: 'instructor' };

/** User management: create, edit, deactivate, reset password, archive. */
export default function AdminUsersPage() {
  const tr = useTr();
  const { user: me } = useUser();
  const addToast = useNotificationStore((s) => s.addToast);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const qs = `?page=${page}&limit=15${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}${role ? `&role=${role}` : ''}`;
  const { data, isLoading, mutate } = useApi<any>(`/users${qs}`);

  const [form, setForm] = useState<any>(EMPTY);
  const [editing, setEditing] = useState<any | null>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [credential, setCredential] = useState<{ username: string; password: string } | null>(null);

  const label = (r: string) => (ROLE_LABEL[r] ? tr(...ROLE_LABEL[r]) : r);
  const canTouch = (u: any) => me?.role === 'admin' || !['admin', 'priest'].includes(u.role);
  const fail = (e: unknown) =>
    addToast(e instanceof ApiError && e.status === 409 ? tr('اسم المستخدم مستخدم من قبل', 'Username already exists') : tr('تعذر إتمام العملية', 'Operation failed'), 'error');

  const openCreate = () => { setEditing(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (u: any) => {
    setEditing(u);
    setForm({ username: u.username, firstName: u.firstName, lastName: u.lastName, email: u.email || '', phone: u.phone || '', role: u.role });
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body: any = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() || undefined, email: form.email.trim() || undefined };
      if (editing) {
        await apiClient.patch(`/users/${editing.id}`, { ...body, username: form.username.trim(), role: form.role });
        addToast(tr('تم حفظ التعديلات', 'Changes saved'), 'success');
      } else {
        const created = await apiClient.post('/users', { ...body, username: form.username.trim(), role: form.role });
        setCredential({ username: created.username, password: created.temporaryPassword });
      }
      setOpen(false);
      await mutate();
    } catch (err) { fail(err); } finally { setSaving(false); }
  };

  const toggle = async (u: any) => {
    try { await apiClient.patch(`/users/${u.id}/toggle-status`, { isActive: !u.isActive }); await mutate(); } catch (err) { fail(err); }
  };
  const reset = async (u: any) => {
    if (!confirm(tr('إنشاء كلمة مرور مؤقتة جديدة لهذا المستخدم؟', 'Generate a new temporary password for this user?'))) return;
    try {
      const r = await apiClient.post(`/users/${u.id}/reset-password`, {});
      setCredential({ username: r.username, password: r.temporaryPassword });
    } catch (err) { fail(err); }
  };
  const archive = async (u: any) => {
    if (!confirm(tr('أرشفة هذا الحساب؟ سيبقى سجل نشاطه محفوظاً.', 'Archive this account? Its history is kept.'))) return;
    try { await apiClient.delete(`/users/${u.id}`); await mutate(); } catch (err) { fail(err); }
  };

  const users: any[] = data?.data ?? [];

  return (
    <PageTransition className="space-y-6 pb-20 md:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold text-primary">{tr('المستخدمون', 'Users')}</h1>
        <Button variant="primary" icon="person_add" onClick={openCreate}>{tr('مستخدم جديد', 'New user')}</Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder={tr('بحث بالاسم أو اسم المستخدم...', 'Search name or username...')}
          className="flex-1 min-w-[220px] bg-surface-container border border-outline-variant rounded-xl px-4 py-2.5 text-sm"
        />
        <select value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} className="bg-surface-container border border-outline-variant rounded-xl px-4 py-2.5 text-sm">
          <option value="">{tr('كل الأدوار', 'All roles')}</option>
          {ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}
        </select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>
      ) : (
        <div className="grid gap-3">
          {users.map((u) => (
            <Card key={u.id} className="border border-outline-variant bg-surface-container-lowest">
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-extrabold">{u.displayName} <span className="text-xs font-mono text-on-surface-variant">@{u.username}</span></p>
                  <div className="flex gap-2 mt-1">
                    <BadgeTag variant="secondary">{label(u.role)}</BadgeTag>
                    {!u.isActive && <BadgeTag variant="error">{tr('موقوف', 'Inactive')}</BadgeTag>}
                  </div>
                </div>
                {canTouch(u) && u.id !== me?.id && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" onClick={() => openEdit(u)}>{tr('تعديل', 'Edit')}</Button>
                    <Button size="sm" variant="outline" onClick={() => toggle(u)}>{u.isActive ? tr('إيقاف', 'Deactivate') : tr('تفعيل', 'Activate')}</Button>
                    <Button size="sm" variant="outline" onClick={() => reset(u)}>{tr('كلمة مرور', 'Password')}</Button>
                    <Button size="sm" variant="outline" onClick={() => archive(u)}>{tr('أرشفة', 'Archive')}</Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
          {!users.length && <p className="text-center text-on-surface-variant py-10">{tr('لا يوجد مستخدمون.', 'No users.')}</p>}
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex justify-center items-center gap-3">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr('السابق', 'Previous')}</Button>
          <span className="text-sm font-bold">{page} / {data.totalPages}</span>
          <Button size="sm" variant="outline" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>{tr('التالي', 'Next')}</Button>
        </div>
      )}

      <Modal isOpen={open} onClose={() => setOpen(false)} title={editing ? tr('تعديل مستخدم', 'Edit user') : tr('مستخدم جديد', 'New user')}>
        <form onSubmit={save} className="space-y-3">
          <Input label={tr('اسم المستخدم (إنجليزي)', 'Username (English)')} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <Input label={tr('الاسم الأول', 'First name')} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required />
            <Input label={tr('باقي الاسم', 'Last name')} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required />
          </div>
          <Input label={tr('البريد الإلكتروني (اختياري)', 'Email (optional)')} type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label={tr('الهاتف (اختياري)', 'Phone (optional)')} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full bg-surface-container border border-outline-variant rounded-xl px-4 py-3 text-sm">
            {ROLES.filter((r) => me?.role === 'admin' || !['admin', 'priest'].includes(r)).map((r) => <option key={r} value={r}>{label(r)}</option>)}
          </select>
          {!editing && <p className="text-xs text-on-surface-variant">{tr('سيتم إنشاء كلمة مرور مؤقتة تظهر لمرة واحدة.', 'A temporary password is generated and shown once.')}</p>}
          <Button type="submit" variant="primary" fullWidth loading={saving}>{tr('حفظ', 'Save')}</Button>
        </form>
      </Modal>

      <Modal isOpen={!!credential} onClose={() => setCredential(null)} title={tr('بيانات الدخول', 'Login details')}>
        {credential && (
          <div className="space-y-3 text-center">
            <p className="text-sm text-on-surface-variant">{tr('احتفظ بكلمة المرور الآن، فلن تظهر مرة أخرى. سيُطلب من المستخدم تغييرها عند أول دخول.', 'Save this password now; it will not be shown again. The user must change it at first sign-in.')}</p>
            <p dir="ltr" className="font-mono text-lg font-bold">{credential.username}</p>
            <p dir="ltr" className="font-mono text-2xl font-black text-primary select-all">{credential.password}</p>
            <Button variant="outline" fullWidth onClick={() => navigator.clipboard?.writeText(`${credential.username} / ${credential.password}`)}>{tr('نسخ', 'Copy')}</Button>
          </div>
        )}
      </Modal>
    </PageTransition>
  );
}
