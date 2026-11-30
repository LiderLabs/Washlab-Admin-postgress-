'use client';
import { useEffect, useState } from 'react';
import { useQuery, useMutation } from 'convex/react';
import { api } from '@liderlabs/washlab-backend/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { PlanVoucher, GiftVoucher, VOUCHER_TEMPLATES } from '@/components/VoucherCard';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import {
  Repeat, Plus, Copy, Trash2, Loader2, X, Building2, Globe, Search, MessageCircle, Check, ImageIcon, ArrowUp, ArrowDown, Eye, EyeOff,
} from 'lucide-react';

// Service codes a plan can be limited to (same codes vouchers use)
const SERVICE_OPTIONS = [
  { code: 'wash_only', label: 'Wash only' },
  { code: 'wash_and_dry', label: 'Wash & dry' },
  { code: 'dry_only', label: 'Dry only' },
];

type Tab = 'plans' | 'purchases' | 'outbox' | 'gifts';

const fmtDate = (ts?: number) => (ts ? format(new Date(ts), 'd MMM yyyy') : '—');
const money = (n?: number) => `GHS ${(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

const STATUS_STYLES: Record<string, string> = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  expired: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  exhausted: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  pending_payment: 'bg-gray-100 text-gray-500 dark:bg-gray-800',
};

const StatusBadge = ({ status }: { status: string }) => (
  <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${STATUS_STYLES[status] ?? STATUS_STYLES.pending_payment}`}>
    {status.replace('_', ' ')}
  </span>
);

const Modal = ({
  title, onClose, children, wide,
}: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div className={`bg-card border border-border rounded-xl p-6 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto shadow-xl`}>
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-semibold text-lg">{title}</h2>
        <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
      </div>
      {children}
    </div>
  </div>
);

const selectCls = 'mt-1 w-full px-3 py-2 rounded-lg border border-border bg-background text-sm';

// ------------------------------------------------------------------ Plan form

const PlanFormModal = ({ plan, branches, onClose }: { plan?: any; branches: any[]; onClose: () => void }) => {
  const createPlan = useMutation((api as any).subscriptions.createPlan);
  const updatePlan = useMutation((api as any).subscriptions.updatePlan);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: plan?.name ?? '',
    description: plan?.description ?? '',
    price: plan ? String(plan.price) : '',
    loadsIncluded: plan ? String(plan.loadsIncluded) : '',
    validityDays: plan ? String(plan.validityDays) : '30',
    sortOrder: plan ? String(plan.sortOrder ?? 0) : '0',
    branchIds: (plan?.applicableBranches ?? []) as string[],
    serviceTypes: (plan?.applicableServiceTypes ?? []) as string[],
    template: (plan?.template ?? 'everyday') as string,
    headline: (plan?.headline ?? '') as string,
  });

  const toggle = (key: 'branchIds' | 'serviceTypes', val: string) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(val) ? f[key].filter((x) => x !== val) : [...f[key], val],
    }));

  const submit = async () => {
    const price = parseFloat(form.price);
    const loads = parseInt(form.loadsIncluded, 10);
    const days = parseInt(form.validityDays, 10);
    if (!form.name.trim()) return toast.error('Plan name is required');
    if (isNaN(price) || price < 0) return toast.error('Enter a valid price');
    if (isNaN(loads) || loads < 1) return toast.error('Loads included must be at least 1');
    if (isNaN(days) || days < 1) return toast.error('Validity must be at least 1 day');
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        price,
        loadsIncluded: loads,
        validityDays: days,
        sortOrder: parseInt(form.sortOrder, 10) || 0,
        applicableBranches: form.branchIds as any,
        applicableServiceTypes: form.serviceTypes,
        template: form.template,
        headline: form.headline.trim(),
      };
      if (plan) await updatePlan({ planId: plan._id, ...payload });
      else await createPlan(payload);
      toast.success(plan ? 'Plan updated!' : 'Plan created!');
      onClose();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={plan ? 'Edit Plan' : 'New Plan'} onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div className="sm:col-span-2">
          <Label>Plan name *</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Semester Saver" className="mt-1" />
        </div>
        <div className="sm:col-span-2">
          <Label>Description (optional)</Label>
          <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Shown to students" className="mt-1" />
        </div>
        <div>
          <Label>Price (GHS) *</Label>
          <Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="e.g. 150" className="mt-1" />
        </div>
        <div>
          <Label>Loads included *</Label>
          <Input type="number" value={form.loadsIncluded} onChange={(e) => setForm({ ...form, loadsIncluded: e.target.value })} placeholder="e.g. 10" className="mt-1" />
        </div>
        <div>
          <Label>Valid for (days) *</Label>
          <Input type="number" value={form.validityDays} onChange={(e) => setForm({ ...form, validityDays: e.target.value })} className="mt-1" />
        </div>
        <div>
          <Label>Sort order</Label>
          <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className="mt-1" />
        </div>

        <div className="sm:col-span-2">
          <Label className="flex items-center gap-2">
            {form.branchIds.length === 0 ? <Globe className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
            Campuses {form.branchIds.length === 0 && <span className="text-xs text-muted-foreground font-normal">(none selected = all campuses)</span>}
          </Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {branches.map((b: any) => {
              const on = form.branchIds.includes(b._id);
              return (
                <button key={b._id} type="button" onClick={() => toggle('branchIds', b._id)}
                  className={`px-3 py-1.5 rounded-lg border text-sm transition-colors ${on ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}>
                  {b.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="sm:col-span-2">
          <Label>Covers services {form.serviceTypes.length === 0 && <span className="text-xs text-muted-foreground font-normal">(none selected = all services)</span>}</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {SERVICE_OPTIONS.map((s) => {
              const on = form.serviceTypes.includes(s.code);
              return (
                <button key={s.code} type="button" onClick={() => toggle('serviceTypes', s.code)}
                  className={`px-3 py-1.5 rounded-lg border text-sm transition-colors ${on ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}>
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="mb-4 space-y-3">
        <div>
          <Label>Voucher template</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(VOUCHER_TEMPLATES).map(([key, t]) => {
              const on = form.template === key;
              return (
                <button key={key} type="button" onClick={() => setForm({ ...form, template: key })}
                  className={'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition-colors ' + (on ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50')}>
                  <span className="w-3 h-3 rounded-full" style={{ background: t.panel }} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <Label>Headline (optional)</Label>
          <Input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="Leave empty to use the template name or the plan name" className="mt-1" />
        </div>
        <PlanVoucher plan={{ name: form.name || 'Plan name', headline: form.headline, template: form.template, price: parseFloat(form.price) || 0, loadsIncluded: parseInt(form.loadsIncluded, 10) || 0, validityDays: parseInt(form.validityDays, 10) || 0, applicableServiceTypes: form.serviceTypes }} />
      </div>

      {plan && (
        <p className="text-xs text-muted-foreground mb-4">Changes only affect new purchases. Existing subscribers keep what they bought.</p>
      )}
      <div className="flex gap-3 justify-end">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={saving}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          {plan ? 'Save Changes' : 'Create Plan'}
        </Button>
      </div>
    </Modal>
  );
};

// Shrinks the image in the browser so it can be stored directly in the database.
function compressImage(file: File, maxBytes = 900_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let width = Math.min(1000, img.width);
      for (let attempt = 0; attempt < 8; attempt++) {
        const scale = width / img.width;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Could not process image'));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const q of [0.85, 0.75, 0.65, 0.55]) {
          const out = canvas.toDataURL('image/jpeg', q);
          if (out.length <= maxBytes) return resolve(out);
        }
        width = Math.round(width * 0.85);
      }
      reject(new Error('Image is too large to compress. Try a smaller image.'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    img.src = url;
  });
}

// ------------------------------------------------------------- Promo images

const PromoImagesCard = () => {
  const images: any[] | undefined = useQuery((api as any).subscriptions.adminListPromoImages);
  const addImage = useMutation((api as any).subscriptions.adminAddPromoImage);
  const reorder = useMutation((api as any).subscriptions.adminReorderPromoImages);
  const updateImage = useMutation((api as any).subscriptions.adminUpdatePromoImage);
  const deleteImage = useMutation((api as any).subscriptions.adminDeletePromoImage);
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);

  const onPick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) { toast.error(`${file.name}: image files only`); continue; }
        if (file.size > 15 * 1024 * 1024) { toast.error(`${file.name}: must be under 15 MB`); continue; }
        const dataUrl = await compressImage(file);
        await addImage({ dataUrl, title: file.name.replace(/\.[^.]+$/, '') });
        added++;
      }
      if (added) toast.success(added === 1 ? 'Image added' : `${added} images added`);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to upload image');
    } finally {
      setBusy(false);
      setInputKey((k) => k + 1);
    }
  };

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    try { await fn(); } catch (e: any) { toast.error(e?.message || fail); }
  };

  const move = (idx: number, dir: -1 | 1) => {
    if (!images) return;
    const ids = images.map((i) => i._id);
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    run(() => reorder({ ids }), 'Failed to reorder');
  };

  const legacyOnly = images?.length === 1 && images[0].legacy;

  return (
    <div className="bg-card border border-border rounded-xl p-5 mb-6">
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-muted-foreground" />
            <h3 className="font-semibold text-sm">Promo images</h3>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Shown in the phone on the landing page and on the subscription page. Number 1 shows first. Portrait images work best.
          </p>
        </div>
        <label className={`shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium cursor-pointer ${busy ? 'opacity-50 pointer-events-none' : ''}`}>
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          {busy ? 'Uploading…' : 'Add images'}
          <input key={inputKey} type="file" accept="image/*" multiple hidden onChange={(e) => onPick(e.target.files)} />
        </label>
      </div>

      {legacyOnly && (
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-3">
          This is your earlier single flyer. Add another image and it becomes number 1 automatically.
        </p>
      )}

      <div className="mt-4">
        {images === undefined ? (
          <div className="h-28 rounded-lg bg-muted/40 animate-pulse" />
        ) : images.length === 0 ? (
          <div className="h-28 rounded-lg border border-dashed border-border flex items-center justify-center text-xs text-muted-foreground">
            No images yet. Add one to show it to customers.
          </div>
        ) : (
          <ul className="space-y-3">
            {images.map((img, idx) => (
              <li key={img._id ?? 'legacy'} className={`flex gap-3 rounded-lg border border-border p-2 ${img.isActive ? '' : 'opacity-60'}`}>
                <div className="relative w-20 h-28 shrink-0 rounded-md overflow-hidden bg-muted/40">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="" className="w-full h-full object-contain" />
                  <span className="absolute left-1 top-1 rounded bg-black/70 px-1.5 text-xs font-semibold text-white">{idx + 1}</span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <Input
                    defaultValue={img.title ?? ''}
                    placeholder="Caption (optional)"
                    disabled={img.legacy}
                    onBlur={(e) => e.target.value !== (img.title ?? '') && run(() => updateImage({ id: img._id, title: e.target.value }), 'Failed to save caption')}
                    className="h-8 text-sm"
                  />
                  {!img.legacy && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button variant="outline" size="sm" onClick={() => move(idx, -1)} disabled={idx === 0} className="h-8 gap-1">
                        <ArrowUp className="w-3.5 h-3.5" />Earlier
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => move(idx, 1)} disabled={idx === images.length - 1} className="h-8 gap-1">
                        <ArrowDown className="w-3.5 h-3.5" />Later
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 gap-1"
                        onClick={() => run(() => updateImage({ id: img._id, isActive: !img.isActive }), 'Failed to update')}>
                        {img.isActive ? <><EyeOff className="w-3.5 h-3.5" />Hide</> : <><Eye className="w-3.5 h-3.5" />Show</>}
                      </Button>
                      <Button variant="outline" size="sm" className="h-8 text-destructive hover:text-destructive"
                        onClick={() => confirm('Delete this image?') && run(async () => { await deleteImage({ id: img._id }); toast.success('Image deleted'); }, 'Failed to delete')}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ Plans tab

const PlansTab = ({ branches, getBranchName }: { branches: any[]; getBranchName: (id: string) => string }) => {
  const plans = useQuery((api as any).subscriptions.adminListPlans);
  const updatePlan = useMutation((api as any).subscriptions.updatePlan);
  const deletePlan = useMutation((api as any).subscriptions.deletePlan);
  const [editing, setEditing] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggleActive = async (p: any) => {
    try {
      await updatePlan({ planId: p._id, isActive: !p.isActive });
      toast.success(`Plan ${!p.isActive ? 'enabled' : 'disabled'}`);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to update plan');
    }
  };

  const remove = async (p: any) => {
    if (!confirm(`Delete "${p.name}"? Existing subscribers keep their subscriptions.`)) return;
    setBusyId(p._id);
    try {
      await deletePlan({ planId: p._id });
      toast.success('Plan deleted');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to delete plan');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PromoImagesCard />
      <div className="flex justify-end mb-6">
        <Button onClick={() => setCreating(true)} className="gap-2 w-full sm:w-auto">
          <Plus className="w-4 h-4 shrink-0" /><span>Create Plan</span>
        </Button>
      </div>

      {plans === undefined ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
      ) : plans.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Repeat className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No plans yet. Create one so students can start buying.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {plans.map((p: any) => {
            const scoped = p.applicableBranches?.length > 0;
            return (
              <div key={p._id} className={`bg-card rounded-xl border p-6 ${p.isActive ? 'border-border' : 'border-border/50 opacity-60'}`}>
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-lg text-foreground">{p.name}</h3>
                    {p.description && <p className="text-xs text-muted-foreground mt-0.5">{p.description}</p>}
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full ${p.isActive ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-800'}`}>
                    {p.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="text-3xl font-bold text-foreground mb-1">{money(p.price)}</p>
                <p className="text-sm text-muted-foreground mb-4">
                  {p.loadsIncluded} load{p.loadsIncluded === 1 ? '' : 's'} · valid {p.validityDays} days
                  {p.loadsIncluded > 0 && <> · {money(p.price / p.loadsIncluded)}/load</>}
                </p>
                <div className="flex flex-wrap gap-1.5 mb-4">
                  <span className={`text-xs px-2 py-1 rounded-full flex items-center gap-1 ${scoped ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-muted text-muted-foreground'}`}>
                    {scoped ? <Building2 className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                    {scoped ? p.applicableBranches.map(getBranchName).join(', ') : 'All campuses'}
                  </span>
                  <span className="text-xs px-2 py-1 rounded-full bg-muted text-muted-foreground">
                    {p.applicableServiceTypes?.length
                      ? p.applicableServiceTypes.map((c: string) => SERVICE_OPTIONS.find((s) => s.code === c)?.label ?? c).join(', ')
                      : 'All services'}
                  </span>
                </div>
                <div className="pt-4 border-t border-border flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{p.soldCount} active subscriber{p.soldCount === 1 ? '' : 's'}</span>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="sm" onClick={() => toggleActive(p)} className={p.isActive ? 'text-amber-600 hover:text-amber-700' : 'text-green-600 hover:text-green-700'}>
                      {p.isActive ? 'Disable' : 'Enable'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditing(p)} className="text-muted-foreground hover:text-foreground">Edit</Button>
                    <Button variant="ghost" size="sm" onClick={() => remove(p)} disabled={busyId === p._id} className="text-destructive hover:text-destructive">
                      {busyId === p._id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {creating && <PlanFormModal branches={branches} onClose={() => setCreating(false)} />}
      {editing && <PlanFormModal plan={editing} branches={branches} onClose={() => setEditing(null)} />}
    </div>
  );
};

// ------------------------------------------------------- Subscription detail

const DetailModal = ({ subscriptionId, onClose }: { subscriptionId: string; onClose: () => void }) => {
  const data = useQuery((api as any).subscriptions.adminGetSubscription, { subscriptionId: subscriptionId as any });
  const adjust = useMutation((api as any).subscriptions.adminAdjustLoads);
  const cancel = useMutation((api as any).subscriptions.adminCancel);
  const [delta, setDelta] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [busy, setBusy] = useState(false);

  const s = data?.subscription;

  const doAdjust = async () => {
    const d = parseInt(delta, 10);
    if (isNaN(d) || d === 0) return toast.error('Enter a non-zero number (negative removes loads)');
    if (!adjustReason.trim()) return toast.error('A reason is required');
    setBusy(true);
    try {
      await adjust({ subscriptionId: subscriptionId as any, delta: d, reason: adjustReason });
      toast.success('Loads adjusted');
      setDelta(''); setAdjustReason('');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to adjust');
    } finally { setBusy(false); }
  };

  const doCancel = async () => {
    if (!cancelReason.trim()) return toast.error('A reason is required');
    if (!confirm('Cancel this subscription? The customer will no longer be able to use it.')) return;
    setBusy(true);
    try {
      await cancel({ subscriptionId: subscriptionId as any, reason: cancelReason });
      toast.success('Subscription cancelled');
      setCancelReason('');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to cancel');
    } finally { setBusy(false); }
  };

  return (
    <Modal title="Subscription Details" onClose={onClose} wide>
      {!data || !s ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div><p className="text-xs text-muted-foreground">Customer</p><p className="font-medium">{s.customerName}</p><p className="text-muted-foreground">{s.phoneNumber}</p></div>
            <div><p className="text-xs text-muted-foreground">Plan</p><p className="font-medium">{s.planName}</p><p className="text-muted-foreground">{money(s.planPrice)}</p></div>
            <div><p className="text-xs text-muted-foreground">Loads</p><p className="font-medium">{s.loadsUsed} used / {s.loadsTotal}</p><p className="text-muted-foreground">{s.loadsRemaining} left</p></div>
            <div><p className="text-xs text-muted-foreground">Status</p><StatusBadge status={s.status} /><p className="text-muted-foreground mt-1">Expires {fmtDate(s.expiresAt)}</p></div>
            <div><p className="text-xs text-muted-foreground">Code</p><code className="font-bold bg-muted px-2 py-0.5 rounded">{s.code}</code></div>
            <div><p className="text-xs text-muted-foreground">Source</p><p>{s.source === 'online' ? 'Online (Paystack)' : 'Added by admin'}</p></div>
            <div><p className="text-xs text-muted-foreground">Paid</p><p>{fmtDate(s.paidAt ?? s.activatedAt)}</p></div>
            <div><p className="text-xs text-muted-foreground">Reference</p><p className="break-all text-xs">{data.paymentReference ?? '—'}</p></div>
          </div>

          <div>
            <h3 className="font-semibold mb-2">Usage history</h3>
            {data.usages.length === 0 ? (
              <p className="text-sm text-muted-foreground">No loads used yet.</p>
            ) : (
              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs text-muted-foreground">
                    <tr><th className="text-left p-2">Date</th><th className="text-left p-2">Order</th><th className="text-left p-2">Loads</th><th className="text-left p-2">Left after</th><th className="text-left p-2">Attendant</th></tr>
                  </thead>
                  <tbody>
                    {data.usages.map((u: any) => (
                      <tr key={u._id} className="border-t border-border">
                        <td className="p-2">{format(new Date(u.usedAt), 'd MMM yyyy, HH:mm')}</td>
                        <td className="p-2">{u.orderNumber ?? '—'}</td>
                        <td className="p-2">{u.loadsUsed}</td>
                        <td className="p-2">{u.loadsRemainingAfter}</td>
                        <td className="p-2">{u.attendantName ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {s.status !== 'cancelled' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-border">
              <div>
                <h3 className="font-semibold mb-2 text-sm">Correct loads</h3>
                <div className="flex gap-2 mb-2">
                  <Input type="number" value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="+2 or -1" className="w-28" />
                  <Input value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Reason" />
                </div>
                <Button size="sm" variant="outline" onClick={doAdjust} disabled={busy}>Apply adjustment</Button>
              </div>
              <div>
                <h3 className="font-semibold mb-2 text-sm text-destructive">Cancel subscription</h3>
                <Input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Reason (required)" className="mb-2" />
                <Button size="sm" variant="outline" onClick={doCancel} disabled={busy} className="text-destructive hover:text-destructive">Cancel subscription</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
};

// ------------------------------------------------------------ Grant modal

const GrantModal = ({ branches, onClose }: { branches: any[]; onClose: () => void }) => {
  const plans: any[] = useQuery((api as any).subscriptions.adminListPlans) ?? [];
  const grant = useMutation((api as any).subscriptions.adminGrant);
  const [form, setForm] = useState({ name: '', phone: '', planId: '', branchId: '', note: '' });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!form.name.trim()) return toast.error('Customer name is required');
    if (form.phone.replace(/\D/g, '').length < 9) return toast.error('Enter a valid phone number');
    if (!form.planId) return toast.error('Select a plan');
    setSaving(true);
    try {
      const res = await grant({
        customerName: form.name,
        phoneNumber: form.phone,
        planId: form.planId as any,
        purchaseBranchId: (form.branchId || undefined) as any,
        note: form.note || undefined,
      });
      navigator.clipboard?.writeText(res.code);
      toast.success(`Subscription created. Code ${res.code} copied.`);
      onClose();
    } catch (e: any) {
      toast.error(e?.message || 'Failed to create subscription');
    } finally { setSaving(false); }
  };

  return (
    <Modal title="Add Subscription (paid at counter)" onClose={onClose}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div><Label>Customer name *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" /></div>
        <div><Label>Phone *</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="024 123 4567" className="mt-1" /></div>
        <div>
          <Label>Plan *</Label>
          <select value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })} className={selectCls}>
            <option value="">Select a plan...</option>
            {plans.filter((p) => p.isActive).map((p) => <option key={p._id} value={p._id}>{p.name} — {money(p.price)}</option>)}
          </select>
        </div>
        <div>
          <Label>Campus (optional)</Label>
          <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className={selectCls}>
            <option value="">—</option>
            {branches.map((b: any) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2"><Label>Note (optional)</Label><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Paid cash to Ama, receipt #123" className="mt-1" /></div>
      </div>
      <div className="flex gap-3 justify-end">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit} disabled={saving}>{saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}Create</Button>
      </div>
    </Modal>
  );
};

// -------------------------------------------------------------- Purchases tab

const PurchasesTab = ({ branchId, branches, getBranchName, rangeArgs }: { branchId: string; branches: any[]; getBranchName: (id: string) => string; rangeArgs: { startDate?: number; endDate?: number } }) => {
  const plans: any[] = useQuery((api as any).subscriptions.adminListPlans) ?? [];
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('');
  const [planId, setPlanId] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [granting, setGranting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const rows = useQuery((api as any).subscriptions.adminListSubscriptions, {
    branchId: (branchId || undefined) as any,
    planId: (planId || undefined) as any,
    status: (status || undefined) as any,
    search: debounced || undefined,
    ...rangeArgs,
  });

  return (
    <div>
      <div className="flex flex-col lg:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone or code" className="pl-9" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="px-3 py-2 rounded-lg border border-border bg-background text-sm">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="exhausted">Used up</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="px-3 py-2 rounded-lg border border-border bg-background text-sm">
          <option value="">All plans</option>
          {plans.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
        </select>
        <Button onClick={() => setGranting(true)} className="gap-2"><Plus className="w-4 h-4" />Add Subscription</Button>
      </div>

      {rows === undefined ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
      ) : rows.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground"><Repeat className="w-12 h-12 mx-auto mb-4 opacity-30" /><p>No subscriptions found.</p></div>
      ) : (
        <div className="bg-card border border-border rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="text-left p-3">Customer</th>
                <th className="text-left p-3">Plan</th>
                <th className="text-left p-3">Code</th>
                <th className="text-left p-3">Loads</th>
                <th className="text-left p-3">Status</th>
                <th className="text-left p-3">Campus</th>
                <th className="text-left p-3">Expires</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r: any) => (
                <tr key={r._id} className="border-t border-border hover:bg-muted/30">
                  <td className="p-3"><p className="font-medium">{r.customerName}</p><p className="text-xs text-muted-foreground">{r.phoneNumber}</p></td>
                  <td className="p-3"><p>{r.planName}</p><p className="text-xs text-muted-foreground">{money(r.planPrice)}{r.source === 'admin_grant' ? ' · counter' : ''}</p></td>
                  <td className="p-3">
                    <button className="inline-flex items-center gap-1.5 font-mono text-xs bg-muted px-2 py-1 rounded" onClick={() => { navigator.clipboard.writeText(r.code); toast.success('Code copied!'); }}>
                      {r.code}<Copy className="w-3 h-3 text-muted-foreground" />
                    </button>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <span className="font-medium">{r.loadsRemaining}</span> <span className="text-muted-foreground">left of {r.loadsTotal}</span>
                  </td>
                  <td className="p-3"><StatusBadge status={r.status} /></td>
                  <td className="p-3">{r.purchaseBranchId ? getBranchName(r.purchaseBranchId) : '—'}</td>
                  <td className="p-3 whitespace-nowrap">{fmtDate(r.expiresAt)}</td>
                  <td className="p-3 text-right"><Button variant="ghost" size="sm" onClick={() => setDetailId(r._id)}>Details</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailId && <DetailModal subscriptionId={detailId} onClose={() => setDetailId(null)} />}
      {granting && <GrantModal branches={branches} onClose={() => setGranting(false)} />}
    </div>
  );
};

// ---------------------------------------------------------------- Outbox tab

const OutboxTab = () => {
  const items = useQuery((api as any).subscriptions.adminOtpOutbox);
  const markDelivered = useMutation((api as any).subscriptions.adminMarkOtpDelivered);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const live = (items ?? []).filter((i: any) => i.expiresAt > now);

  return (
    <div>
      <p className="text-sm text-muted-foreground mb-6 max-w-2xl">
        Verification codes requested by attendants appear here. Send each one to the customer on WhatsApp.
        Codes expire after 5 minutes and attendants never see them.
      </p>
      {items === undefined ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-muted-foreground" /></div>
      ) : live.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground"><MessageCircle className="w-12 h-12 mx-auto mb-4 opacity-30" /><p>No pending codes.</p></div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {live.map((i: any) => {
            const secs = Math.max(0, Math.floor((i.expiresAt - now) / 1000));
            return (
              <div key={i.otpId} className="bg-card rounded-xl border border-border p-6">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="font-semibold">{i.customerName}</p>
                    <p className="text-xs text-muted-foreground">{i.phoneNumber}</p>
                    <p className="text-xs text-muted-foreground">{i.planName}</p>
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full tabular-nums ${secs < 60 ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' : 'bg-muted text-muted-foreground'}`}>
                    {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
                  </span>
                </div>
                <p className="text-3xl font-bold tracking-[0.3em] font-mono text-foreground mb-4">{i.code}</p>
                <div className="flex items-center gap-2">
                  <a
                    href={i.waLink}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => markDelivered({ otpId: i.otpId }).catch(() => {})}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-green-600 hover:bg-green-700 text-white text-sm font-medium"
                  >
                    <MessageCircle className="w-4 h-4" />Send on WhatsApp
                  </a>
                  {i.deliveredAt && (
                    <span className="inline-flex items-center gap-1 text-xs text-green-600"><Check className="w-3.5 h-3.5" />Sent</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------- Page

// ------------------------------------------------------------- Gift vouchers tab

const GiftVouchersTab = ({ branches }: { branches: any[] }) => {
  const batches: any[] | undefined = useQuery((api as any).vouchers.adminBatches);
  const createBatch = useMutation((api as any).vouchers.createBatch);
  const deactivateBatch = useMutation((api as any).vouchers.adminDeactivateBatch);
  const [form, setForm] = useState({ count: '10', value: '40', name: '', template: 'everyday', validUntil: '', branchIds: [] as string[] });
  const [saving, setSaving] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const items: any[] | undefined = useQuery((api as any).vouchers.adminBatchVouchers, openId ? { batchId: openId } : 'skip');

  const toggleBranch = (id: string) =>
    setForm((f) => ({ ...f, branchIds: f.branchIds.includes(id) ? f.branchIds.filter((x) => x !== id) : [...f.branchIds, id] }));

  const shareText = (i: any) =>
    'WashLab gift voucher: ' + money(i.discountValue) + ' off a wash and dry.\nCode: ' + i.code +
    (i.validUntil ? '\nValid until ' + fmtDate(i.validUntil) : '') +
    '\nGive this code to the attendant when you pay. One use only.\nwww.washlab.app';

  const generate = async () => {
    const count = parseInt(form.count, 10);
    const value = parseFloat(form.value);
    if (isNaN(count) || count < 1 || count > 200) return toast.error('Count must be 1 to 200');
    if (isNaN(value) || value <= 0) return toast.error('Enter the amount off');
    let validUntil: number | undefined;
    if (form.validUntil) {
      validUntil = new Date(form.validUntil + 'T23:59:59').getTime();
      if (validUntil < Date.now()) return toast.error('Expiry date must be in the future');
    }
    setSaving(true);
    try {
      const res: any = await createBatch({
        count,
        value,
        name: form.name.trim() || undefined,
        template: form.template,
        validUntil,
        applicableBranches: form.branchIds.length ? (form.branchIds as any) : undefined,
        applicableServiceTypes: ['wash_and_dry'],
      });
      toast.success(count + ' voucher' + (count === 1 ? '' : 's') + ' created');
      setOpenId(res.batchId);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to create vouchers');
    } finally {
      setSaving(false);
    }
  };

  const copyCodes = () => {
    if (!items?.length) return;
    navigator.clipboard?.writeText(items.map((i) => i.code).join('\n'));
    toast.success('Codes copied');
  };

  const downloadCsv = () => {
    if (!items?.length) return;
    const rows = ['code,amount_off,expires,status,used_at,order,campus,attendant'].concat(
      items.map((i) =>
        [
          i.code,
          i.discountValue,
          i.validUntil ? format(new Date(i.validUntil), 'yyyy-MM-dd') : '',
          i.used ? 'used' : i.isActive ? 'available' : 'switched off',
          i.usage ? format(new Date(i.usage.usedAt), 'yyyy-MM-dd HH:mm') : '',
          i.usage?.orderNumber ?? '',
          i.usage?.branchName ?? '',
          i.usage?.attendantName ?? '',
        ].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(',')
      )
    );
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'gift-vouchers-' + openId + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const switchOff = async () => {
    if (!openId || !confirm('Switch off every unused voucher in this batch? Used ones are not affected.')) return;
    try {
      const r: any = await deactivateBatch({ batchId: openId });
      toast.success(r.changed + ' voucher' + (r.changed === 1 ? '' : 's') + ' switched off');
    } catch (e: any) {
      toast.error(e?.message || 'Failed');
    }
  };

  return (
    <div className="space-y-8">
      <style>{'@media print{body *{visibility:hidden}.gv-print,.gv-print *{visibility:visible}.gv-print{position:absolute;left:0;top:0;width:100%}.gv-print .gv-cell{break-inside:avoid;page-break-inside:avoid}.gv-actions{display:none}}'}</style>

      <div className="bg-card border border-border rounded-xl p-5 space-y-4">
        <div>
          <h3 className="font-semibold">Generate one-time vouchers</h3>
          <p className="text-xs text-muted-foreground mt-1">
            Each code works once, takes the amount off a wash and dry order, and is entered by the attendant like any voucher. No verification step.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div><Label>How many</Label><Input type="number" value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} className="mt-1" /></div>
          <div><Label>Amount off (GHS)</Label><Input type="number" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="mt-1" /></div>
          <div><Label>Expires (optional)</Label><Input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} className="mt-1" /></div>
          <div><Label>Label (optional)</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Freshers gift" className="mt-1" /></div>
        </div>
        <div>
          <Label>Template</Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(VOUCHER_TEMPLATES).map(([key, t]) => (
              <button key={key} type="button" onClick={() => setForm({ ...form, template: key })}
                className={'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm transition-colors ' + (form.template === key ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50')}>
                <span className="w-3 h-3 rounded-full" style={{ background: t.panel }} />{t.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label className="flex items-center gap-2">
            {form.branchIds.length === 0 ? <Globe className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
            Campuses {form.branchIds.length === 0 && <span className="text-xs text-muted-foreground font-normal">(none selected = all campuses)</span>}
          </Label>
          <div className="mt-2 flex flex-wrap gap-2">
            {branches.map((b: any) => (
              <button key={b._id} type="button" onClick={() => toggleBranch(b._id)}
                className={'px-3 py-1.5 rounded-lg border text-sm transition-colors ' + (form.branchIds.includes(b._id) ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50')}>
                {b.name}
              </button>
            ))}
          </div>
        </div>
        <div className="max-w-md">
          <GiftVoucher voucher={{ code: 'GV-XXXXXX', name: form.name, template: form.template, discountValue: parseFloat(form.value) || 0, validUntil: form.validUntil ? new Date(form.validUntil + 'T23:59:59').getTime() : undefined, applicableServiceTypes: ['wash_and_dry'] }} />
        </div>
        <Button onClick={generate} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Generate
        </Button>
      </div>

      <div>
        <h3 className="font-semibold mb-3">Recent batches</h3>
        {batches === undefined ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : batches.length === 0 ? (
          <p className="text-sm text-muted-foreground">No batches yet.</p>
        ) : (
          <div className="bg-card border border-border rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr><th className="text-left p-3">Batch</th><th className="text-left p-3">Amount off</th><th className="text-left p-3">Used</th><th className="text-left p-3">Expires</th><th className="text-left p-3">Created</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {batches.map((b: any) => (
                  <tr key={b.batchId} className={'border-t border-border ' + (openId === b.batchId ? 'bg-muted/40' : '')}>
                    <td className="p-3"><p className="font-medium">{b.name || 'Gift voucher'}</p><p className="text-xs text-muted-foreground">{b.total} codes</p></td>
                    <td className="p-3">{money(b.value)}</td>
                    <td className="p-3 whitespace-nowrap">{b.used} of {b.total}</td>
                    <td className="p-3 whitespace-nowrap">{b.validUntil ? fmtDate(b.validUntil) : 'No expiry'}</td>
                    <td className="p-3 whitespace-nowrap">{fmtDate(b.createdAt)}</td>
                    <td className="p-3 text-right"><Button variant="ghost" size="sm" onClick={() => setOpenId(openId === b.batchId ? null : b.batchId)}>{openId === b.batchId ? 'Close' : 'Open'}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {openId && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} disabled={!items?.length}>Print / save as PDF</Button>
            <Button variant="outline" size="sm" onClick={copyCodes} disabled={!items?.length} className="gap-2"><Copy className="w-3.5 h-3.5" />Copy codes</Button>
            <Button variant="outline" size="sm" onClick={downloadCsv} disabled={!items?.length}>Download CSV</Button>
            <Button variant="outline" size="sm" onClick={switchOff} disabled={!items?.length} className="text-destructive hover:text-destructive">Switch off unused</Button>
          </div>
          {items === undefined ? (
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          ) : (
            <div className="gv-print grid grid-cols-1 md:grid-cols-2 gap-4">
              {items.map((i: any) => (
                <div key={i._id} className="gv-cell space-y-2">
                  <GiftVoucher voucher={i} />
                  {i.usage && (
                    <div className="gv-actions text-xs text-muted-foreground rounded-lg bg-muted/50 p-2">
                      Used {format(new Date(i.usage.usedAt), 'd MMM yyyy, h:mm a')} on order {i.usage.orderNumber ?? '-'}
                      {i.usage.branchName ? ' at ' + i.usage.branchName : ''}{i.usage.attendantName ? ' by ' + i.usage.attendantName : ''}.{' '}
                      {money(i.usage.discountAmount)} off ({money(i.usage.orderTotalBefore)} to {money(i.usage.orderTotalAfter)}).
                      {i.usage.orderPaid ? '' : ' Order not paid yet.'}
                    </div>
                  )}
                  {!i.used && i.isActive && (
                    <div className="gv-actions flex gap-2">
                      <Button variant="outline" size="sm" className="gap-2" onClick={() => { navigator.clipboard?.writeText(shareText(i)); toast.success('Message copied'); }}>
                        <Copy className="w-3.5 h-3.5" />Copy message
                      </Button>
                      <a href={'https://wa.me/?text=' + encodeURIComponent(shareText(i))} target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-2 px-3 h-9 rounded-md bg-green-600 hover:bg-green-700 text-white text-sm font-medium">
                        <MessageCircle className="w-3.5 h-3.5" />WhatsApp
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Subscriptions = () => {
  const [tab, setTab] = useState<Tab>('plans');
  const [branchId, setBranchId] = useState('');
  // null = all time
  const [range, setRange] = useState<{ from: Date; to: Date } | null>(null);
  const rangeArgs = range
    ? { startDate: startOfDay(range.from).getTime(), endDate: endOfDay(range.to).getTime() }
    : {};
  const periodLabel = range
    ? `${format(range.from, 'MMM d')} – ${format(range.to, 'MMM d, yyyy')}`
    : 'All time';
  const branches: any[] = useQuery((api as any).branches.getActive) ?? [];
  const stats = useQuery((api as any).subscriptions.adminStats, { branchId: (branchId || undefined) as any, ...rangeArgs });
  const outbox = useQuery((api as any).subscriptions.adminOtpOutbox);
  const pendingCount = (outbox ?? []).length;

  const getBranchName = (id: string) => branches.find((b: any) => b._id === id)?.name ?? id;

  const tabBtn = (id: Tab, label: string, badge?: number) => (
    <button
      key={id}
      onClick={() => setTab(id)}
      className={`px-4 py-2 rounded-lg border text-sm transition-colors flex items-center gap-2 ${tab === id ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}
    >
      {label}
      {!!badge && <span className="min-w-5 h-5 px-1.5 rounded-full bg-destructive text-destructive-foreground text-xs flex items-center justify-center">{badge}</span>}
    </button>
  );

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Subscriptions</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Set plans, track what students bought, and send verification codes</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <DateRangePicker
            from={range?.from ?? subDays(new Date(), 29)}
            to={range?.to ?? new Date()}
            onChange={(f: Date, t: Date) => setRange({ from: f, to: t })}
          />
          {range && (
            <Button variant="ghost" size="sm" onClick={() => setRange(null)} className="h-9 text-xs text-muted-foreground hover:text-foreground">
              <X className="w-3.5 h-3.5 mr-1" />All time
            </Button>
          )}
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="px-3 py-2 h-9 rounded-lg border border-border bg-background text-sm">
            <option value="">All campuses</option>
            {branches.map((b: any) => <option key={b._id} value={b._id}>{b.name}</option>)}
          </select>
        </div>
      </div>
      <p className="text-xs text-muted-foreground -mt-5 mb-6 sm:text-right">Showing: {periodLabel}{branchId ? ` · ${getBranchName(branchId)}` : ''}</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: range ? 'Sold in period' : 'Subscriptions sold', value: stats?.totalSold },
          { label: 'Still active', value: stats?.activeCount },
          { label: 'Online revenue', value: stats ? money(stats.onlineRevenue) : undefined },
          { label: 'Loads redeemed', value: stats?.loadsRedeemed },
        ].map((c) => (
          <div key={c.label} className="bg-card border border-border rounded-xl p-4">
            <p className="text-xs text-muted-foreground">{c.label}</p>
            <p className="text-2xl font-bold text-foreground mt-1">{c.value ?? '…'}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {tabBtn('plans', 'Plans')}
        {tabBtn('purchases', 'Purchases')}
        {tabBtn('outbox', 'OTP Outbox', pendingCount)}
        {tabBtn('gifts', 'Gift vouchers')}
      </div>

      {tab === 'plans' && <PlansTab branches={branches} getBranchName={getBranchName} />}
      {tab === 'purchases' && <PurchasesTab branchId={branchId} branches={branches} getBranchName={getBranchName} rangeArgs={rangeArgs} />}
      {tab === 'outbox' && <OutboxTab />}
      {tab === 'gifts' && <GiftVouchersTab branches={branches} />}
    </div>
  );
};

export default Subscriptions;
