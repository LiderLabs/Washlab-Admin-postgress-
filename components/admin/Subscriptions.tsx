'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { fetchApi } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { PlanVoucher, VOUCHER_TEMPLATES } from '@/components/VoucherCard';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { format, subDays } from 'date-fns';
import { Building2, Copy, Eye, EyeOff, Loader2, Plus, Search, Trash2, X } from 'lucide-react';

const BASE = '/v1/admin/subscriptions';
type Branch = { id: string; _id: string; name: string };
type Plan = {
  id: string; _id: string; name: string; description: string | null; pricePesewas: number | string;
  price: number; loadsIncluded: number; validityDays: number; applicableBranches: string[];
  applicableServiceTypes: string[]; template: string | null; headline: string | null;
  sortOrder: number; isActive: boolean; soldCount?: number;
};
type SubscriptionRow = {
  id: string; _id: string; customerName: string; phoneNumber: string; planName: string;
  planPriceGhs: number; code: string; loadsRemaining: number; loadsTotal: number;
  status: string; purchaseBranchId: string | null; expiresAt: string | null; source: string;
};
const SERVICE_OPTIONS = [
  { code: 'wash_only', label: 'Wash only' },
  { code: 'wash_and_dry', label: 'Wash & dry' },
  { code: 'dry_only', label: 'Dry only' },
];

async function getAdminToken(getToken: () => Promise<string | null>) {
  const token = await getToken();
  if (!token) throw new Error('Unable to get an authentication token');
  return token;
}

function money(value: number | null | undefined) {
  return `GHS ${(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-card border border-border rounded-xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-semibold text-lg">{title}</h2>
          <Button variant="ghost" size="icon" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>
        {children}
      </div>
    </div>
  );
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1000 / image.width);
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      if (!context) return reject(new Error('Could not process image'));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.75));
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image'));
    };
    image.src = url;
  });
}

function PromoImages() {
  const { getToken } = useAuth();
  const [images, setImages] = useState<Array<{ id: string; title: string; imageUrl: string; isActive: boolean }>>();
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const token = await getAdminToken(getToken);
    setImages(await fetchApi(`${BASE}/promo-images`, { token }));
  };
  useEffect(() => {
    void refresh().catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to load promo images'));
  }, [getToken]);

  const update = async (id: string, method: 'PATCH' | 'DELETE', body?: unknown) => {
    const token = await getAdminToken(getToken);
    await fetchApi(`${BASE}/promo-images/${id}`, { method, token, body });
    await refresh();
  };
  const addImages = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const token = await getAdminToken(getToken);
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) throw new Error(`${file.name}: select an image file`);
        if (file.size > 15 * 1024 * 1024) throw new Error(`${file.name}: image must be under 15 MB`);
        await fetchApi(`${BASE}/promo-images`, {
          method: 'POST', token,
          body: { title: file.name.replace(/\.[^.]+$/, ''), imageUrl: await compressImage(file) },
        });
      }
      await refresh();
      toast.success('Promo images uploaded');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to upload image');
    } finally {
      setBusy(false);
    }
  };
  const reorder = async (index: number, direction: -1 | 1) => {
    if (!images) return;
    const ids = images.map((image) => image.id);
    const other = index + direction;
    if (other < 0 || other >= ids.length) return;
    [ids[index], ids[other]] = [ids[other], ids[index]];
    try {
      const token = await getAdminToken(getToken);
      await fetchApi(`${BASE}/promo-images/order`, { method: 'PUT', token, body: { ids } });
      await refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to reorder images');
    }
  };

  return (
    <section className="bg-card border border-border rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div><h3 className="font-semibold">Promo images</h3><p className="text-xs text-muted-foreground">Manage customer subscription promotion images.</p></div>
        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm cursor-pointer">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Add images
          <input type="file" accept="image/*" multiple hidden disabled={busy} onChange={(event) => void addImages(event.target.files)} />
        </label>
      </div>
      {images === undefined ? <Loader2 className="w-5 h-5 animate-spin" /> : images.length === 0 ? (
        <p className="text-sm text-muted-foreground">No promo images.</p>
      ) : (
        <div className="space-y-3">
          {images.map((image, index) => (
            <div key={image.id} className="flex gap-3 items-center border rounded-lg p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.imageUrl} alt={image.title} className="w-14 h-20 rounded object-cover" />
              <div className="min-w-0 flex-1 space-y-1">
                <Input defaultValue={image.title} aria-label="Image caption" onBlur={(event) => {
                  if (event.target.value.trim() && event.target.value !== image.title) {
                    void update(image.id, 'PATCH', { title: event.target.value.trim() })
                      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to update caption'));
                  }
                }} />
                <p className="text-xs text-muted-foreground">{image.isActive ? 'Visible' : 'Hidden'}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => void reorder(index, -1)} disabled={index === 0}>↑</Button>
              <Button variant="outline" size="sm" onClick={() => void reorder(index, 1)} disabled={index === images.length - 1}>↓</Button>
              <Button variant="outline" size="icon" onClick={() => void update(image.id, 'PATCH', { isActive: !image.isActive }).catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Update failed'))}>
                {image.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </Button>
              <Button variant="outline" size="icon" onClick={() => window.confirm('Delete this image?') && void update(image.id, 'DELETE').catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Delete failed'))}><Trash2 className="w-4 h-4" /></Button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function PlanForm({ plan, branches, onClose, onSaved }: { plan?: Plan; branches: Branch[]; onClose: () => void; onSaved: () => void }) {
  const { getToken } = useAuth();
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [price, setPrice] = useState(plan ? String(plan.price) : '');
  const [loads, setLoads] = useState(plan ? String(plan.loadsIncluded) : '');
  const [days, setDays] = useState(plan ? String(plan.validityDays) : '30');
  const [branchIds, setBranchIds] = useState<string[]>(plan?.applicableBranches ?? []);
  const [serviceTypes, setServiceTypes] = useState<string[]>(plan?.applicableServiceTypes ?? []);
  const [template, setTemplate] = useState(plan?.template ?? 'everyday');
  const [headline, setHeadline] = useState(plan?.headline ?? '');
  const [sortOrder, setSortOrder] = useState(String(plan?.sortOrder ?? 0));
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const priceValue = Number(price);
    if (!name.trim() || !Number.isFinite(priceValue) || priceValue < 0 || Number(loads) < 1 || Number(days) < 1) {
      toast.error('Enter a name, non-negative price, loads, and validity');
      return;
    }
    setSaving(true);
    try {
      const token = await getAdminToken(getToken);
      await fetchApi(plan ? `${BASE}/plans/${plan.id}` : `${BASE}/plans`, {
        method: plan ? 'PATCH' : 'POST',
        token,
        body: {
          name: name.trim(), description: description.trim() || undefined,
          pricePesewas: Math.round(priceValue * 100), loadsIncluded: Number(loads), validityDays: Number(days),
          applicableBranches: branchIds, applicableServiceTypes: serviceTypes,
          template, headline: headline.trim(), sortOrder: Number(sortOrder) || 0,
        },
      });
      toast.success(plan ? 'Plan updated' : 'Plan created');
      onSaved();
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={plan ? 'Edit plan' : 'Create plan'} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Label>Name</Label><Input value={name} onChange={(event) => setName(event.target.value)} /></div>
        <div className="sm:col-span-2"><Label>Description</Label><Input value={description} onChange={(event) => setDescription(event.target.value)} /></div>
        <div><Label>Price (GHS)</Label><Input type="number" value={price} onChange={(event) => setPrice(event.target.value)} /></div>
        <div><Label>Loads included</Label><Input type="number" value={loads} onChange={(event) => setLoads(event.target.value)} /></div>
        <div><Label>Validity (days)</Label><Input type="number" value={days} onChange={(event) => setDays(event.target.value)} /></div>
        <div><Label>Sort order</Label><Input type="number" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} /></div>
        <div className="sm:col-span-2">
          <Label className="flex items-center gap-2"><Building2 className="w-3 h-3" />Branches <span className="text-xs text-muted-foreground">(none selected means all)</span></Label>
          <div className="flex flex-wrap gap-2 mt-2">{branches.map((branch) => (
            <Button key={branch.id} type="button" size="sm" variant={branchIds.includes(branch.id) ? 'default' : 'outline'}
              onClick={() => setBranchIds((ids) => ids.includes(branch.id) ? ids.filter((id) => id !== branch.id) : [...ids, branch.id])}>
              {branch.name}
            </Button>
          ))}</div>
        </div>
        <div className="sm:col-span-2">
          <Label>Services <span className="text-xs text-muted-foreground">(none selected means all)</span></Label>
          <div className="flex flex-wrap gap-2 mt-2">{SERVICE_OPTIONS.map((service) => (
            <Button key={service.code} type="button" size="sm" variant={serviceTypes.includes(service.code) ? 'default' : 'outline'}
              onClick={() => setServiceTypes((types) => types.includes(service.code) ? types.filter((type) => type !== service.code) : [...types, service.code])}>
              {service.label}
            </Button>
          ))}</div>
        </div>
        <div className="sm:col-span-2">
          <Label>Voucher template</Label>
          <div className="flex flex-wrap gap-2 mt-2">{Object.entries(VOUCHER_TEMPLATES).map(([key, item]) => (
            <Button key={key} type="button" size="sm" variant={template === key ? 'default' : 'outline'} onClick={() => setTemplate(key)}>
              <span className="w-3 h-3 rounded-full mr-1" style={{ backgroundColor: item.panel }} />{item.label}
            </Button>
          ))}</div>
        </div>
        <div className="sm:col-span-2"><Label>Headline (optional)</Label><Input value={headline} onChange={(event) => setHeadline(event.target.value)} /></div>
      </div>
      <div className="mt-4"><PlanVoucher plan={{ name: name || 'Plan name', headline, template, price: Number(price) || 0, loadsIncluded: Number(loads) || 0, validityDays: Number(days) || 0, applicableServiceTypes: serviceTypes }} /></div>
      <div className="flex justify-end gap-2 mt-6"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => void save()} disabled={saving}>{saving && <Loader2 className="w-4 h-4 animate-spin mr-2" />}{plan ? 'Save changes' : 'Create plan'}</Button></div>
    </Modal>
  );
}

function PlansTab({ branches }: { branches: Branch[] }) {
  const { getToken } = useAuth();
  const [plans, setPlans] = useState<Plan[]>();
  const [editing, setEditing] = useState<Plan | null>(null);
  const [creating, setCreating] = useState(false);
  const refresh = async () => {
    const token = await getAdminToken(getToken);
    const rows = await fetchApi<Array<Omit<Plan, '_id' | 'price'> & { id: string }>>(`${BASE}/plans`, { token });
    setPlans(rows.map((plan) => ({ ...plan, _id: plan.id, price: Number(plan.pricePesewas) / 100 })));
  };
  useEffect(() => { void refresh().catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to load plans')); }, [getToken]);
  const changePlan = async (plan: Plan, patch: unknown, method: 'PATCH' | 'DELETE') => {
    try {
      const token = await getAdminToken(getToken);
      await fetchApi(`${BASE}/plans/${plan.id}`, { method, token, body: patch });
      await refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Plan update failed'); }
  };
  return (
    <div className="space-y-6">
      <PromoImages />
      <div className="flex justify-end"><Button onClick={() => setCreating(true)}><Plus className="w-4 h-4 mr-2" />Create Plan</Button></div>
      {plans === undefined ? <div className="flex justify-center py-16"><Loader2 className="animate-spin" /></div> : plans.length === 0 ? <p className="text-center py-12 text-muted-foreground">No subscription plans.</p> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((plan) => (
            <article key={plan.id} className="bg-card border rounded-xl p-5">
              <div className="flex justify-between"><div><h3 className="font-semibold">{plan.name}</h3><p className="text-xs text-muted-foreground">{plan.description}</p></div><span className="text-xs">{plan.isActive ? 'Active' : 'Inactive'}</span></div>
              <p className="text-2xl font-bold mt-4">{money(plan.price)}</p>
              <p className="text-sm text-muted-foreground">{plan.loadsIncluded} loads · valid {plan.validityDays} days</p>
              <p className="text-xs text-muted-foreground mt-2">
                {plan.applicableBranches.length
                  ? plan.applicableBranches.map((id) => branches.find((branch) => branch.id === id)?.name ?? id).join(', ')
                  : 'All branches'}
                {' · '}
                {plan.applicableServiceTypes.length
                  ? plan.applicableServiceTypes.map((code) => SERVICE_OPTIONS.find((service) => service.code === code)?.label ?? code).join(', ')
                  : 'All services'}
              </p>
              <p className="text-xs text-muted-foreground mt-2">{plan.soldCount ?? 0} subscriptions sold</p>
              <div className="flex justify-end gap-2 mt-4">
                <Button variant="outline" size="sm" onClick={() => void changePlan(plan, { isActive: !plan.isActive }, 'PATCH')}>{plan.isActive ? 'Disable' : 'Enable'}</Button>
                <Button variant="outline" size="sm" onClick={() => setEditing(plan)}>Edit</Button>
                <Button variant="outline" size="icon" onClick={() => window.confirm(`Delete "${plan.name}"?`) && void changePlan(plan, undefined, 'DELETE')}><Trash2 className="w-4 h-4" /></Button>
              </div>
            </article>
          ))}
        </div>
      )}
      {creating && <PlanForm branches={branches} onClose={() => setCreating(false)} onSaved={() => void refresh()} />}
      {editing && <PlanForm plan={editing} branches={branches} onClose={() => setEditing(null)} onSaved={() => void refresh()} />}
    </div>
  );
}

function GrantModal({ branches, plans, onClose, onSaved }: { branches: Branch[]; plans: Plan[]; onClose: () => void; onSaved: () => void }) {
  const { getToken } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [planId, setPlanId] = useState('');
  const [branchId, setBranchId] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (name.trim().length < 2 || phone.trim().length < 7 || !planId) return toast.error('Enter customer name, phone, and plan');
    setSaving(true);
    try {
      const token = await getAdminToken(getToken);
      const response = await fetchApi<{ code: string }>(`${BASE}/grant`, {
        method: 'POST', token, body: { customerName: name.trim(), phoneNumber: phone.trim(), planId, purchaseBranchId: branchId || undefined, note: note || undefined },
      });
      await navigator.clipboard?.writeText(response.code);
      toast.success(`Subscription created. Code ${response.code} copied.`);
      onSaved(); onClose();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Failed to grant subscription'); }
    finally { setSaving(false); }
  };
  return <Modal title="Grant subscription" onClose={onClose}>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><Label>Customer name</Label><Input value={name} onChange={(event) => setName(event.target.value)} /></div>
      <div><Label>Phone</Label><Input value={phone} onChange={(event) => setPhone(event.target.value)} /></div>
      <div><Label>Plan</Label><select className="w-full border rounded-md bg-background p-2" value={planId} onChange={(event) => setPlanId(event.target.value)}><option value="">Select a plan</option>{plans.filter((plan) => plan.isActive).map((plan) => <option key={plan.id} value={plan.id}>{plan.name} — {money(plan.price)}</option>)}</select></div>
      <div><Label>Branch (optional)</Label><select className="w-full border rounded-md bg-background p-2" value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">None</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></div>
      <div className="sm:col-span-2"><Label>Note (optional)</Label><Input value={note} onChange={(event) => setNote(event.target.value)} /></div>
    </div>
    <div className="flex justify-end gap-2 mt-6"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} disabled={saving}>Create</Button></div>
  </Modal>;
}

function SubscriptionDetail({ id, onClose, onSaved }: { id: string; onClose: () => void; onSaved: () => void }) {
  const { getToken } = useAuth();
  const [data, setData] = useState<any>();
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = async () => {
    const token = await getAdminToken(getToken);
    setData(await fetchApi(`${BASE}/${id}`, { token }));
  };
  useEffect(() => { void refresh().catch((error: unknown) => toast.error(error instanceof Error ? error.message : 'Failed to load details')); }, [getToken, id]);
  const mutate = async (path: string, method: 'PATCH' | 'POST', body: unknown) => {
    if (reason.trim().length < 3) return toast.error('Enter a reason of at least 3 characters');
    setBusy(true);
    try {
      const token = await getAdminToken(getToken);
      await fetchApi(`${BASE}/${id}${path}`, { method, token, body });
      await refresh(); onSaved(); setDelta(''); setReason('');
      toast.success(path.includes('loads') ? 'Loads adjusted' : 'Subscription cancelled');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Request failed'); }
    finally { setBusy(false); }
  };
  const subscription = data?.subscription;
  return <Modal title="Subscription details" onClose={onClose}>
    {!subscription ? <Loader2 className="animate-spin" /> : <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div><p className="text-muted-foreground">Customer</p><p>{subscription.customerName} · {subscription.phoneNumber}</p></div>
        <div><p className="text-muted-foreground">Plan</p><p>{subscription.planName} · {money(subscription.planPriceGhs)}</p></div>
        <div><p className="text-muted-foreground">Status / code</p><p>{subscription.status} · {subscription.code}</p></div>
        <div><p className="text-muted-foreground">Loads</p><p>{subscription.loadsUsed} used / {subscription.loadsRemaining} left of {subscription.loadsTotal}</p></div>
      </div>
      <div><h3 className="font-semibold mb-2">Usage history</h3>{data.usages.length ? data.usages.map((usage: any) => <p key={usage.id} className="text-sm border-t py-2">{format(new Date(usage.usedAt), 'd MMM yyyy HH:mm')} · {usage.orderNumber} · {usage.loadsRemainingAfter} loads remaining</p>) : <p className="text-sm text-muted-foreground">No loads used.</p>}</div>
      {subscription.status !== 'cancelled' && <div className="border-t pt-4 space-y-3">
        <Label>Reason</Label><Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Required for changes" />
        <div className="flex gap-2"><Input type="number" value={delta} onChange={(event) => setDelta(event.target.value)} placeholder="+2 or -1 loads" /><Button variant="outline" disabled={busy} onClick={() => void mutate('/loads', 'PATCH', { delta: Number(delta), reason })}>Adjust loads</Button></div>
        <Button variant="destructive" disabled={busy} onClick={() => window.confirm('Cancel this subscription?') && void mutate('/cancel', 'POST', { reason })}>Cancel subscription</Button>
      </div>}
    </div>}
  </Modal>;
}

function PurchasesTab({ branches, branchId, range, refreshStats }: { branches: Branch[]; branchId: string; range: { from: Date; to: Date } | null; refreshStats: () => void }) {
  const { getToken } = useAuth();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [planId, setPlanId] = useState('');
  const [rows, setRows] = useState<SubscriptionRow[]>();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [grant, setGrant] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const load = async () => {
      const token = await getAdminToken(getToken);
      const params = new URLSearchParams({ limit: '100' });
      if (branchId) params.set('branchId', branchId);
      if (status) params.set('status', status);
      if (planId) params.set('planId', planId);
      if (search.trim()) params.set('search', search.trim());
      if (range) {
        params.set('startDate', String(new Date(range.from).setHours(0, 0, 0, 0)));
        params.set('endDate', String(new Date(range.to).setHours(23, 59, 59, 999)));
      }
      const [items, planItems] = await Promise.all([
        fetchApi<SubscriptionRow[]>(`${BASE}?${params}`, { token }),
        fetchApi<Plan[]>(`${BASE}/plans`, { token }),
      ]);
      if (active) {
        setRows(items.map((item) => ({ ...item, _id: item.id })));
        setPlans(planItems.map((plan) => ({ ...plan, _id: plan.id, price: Number(plan.pricePesewas) / 100 })));
      }
    };
    setRows(undefined);
    void load().catch((error: unknown) => { if (active) toast.error(error instanceof Error ? error.message : 'Failed to load subscriptions'); });
    return () => { active = false; };
  }, [getToken, branchId, status, planId, search, range?.from, range?.to, refreshKey]);
  const refreshPurchases = () => {
    setRefreshKey((current) => current + 1);
    refreshStats();
  };
  return <div>
    <div className="flex flex-col sm:flex-row gap-3 mb-5">
      <div className="relative flex-1"><Search className="w-4 h-4 absolute left-3 top-3 text-muted-foreground" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search customer, phone or code" className="pl-9" /></div>
      <select className="border rounded-md bg-background px-3" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option>{['active', 'expired', 'exhausted', 'cancelled', 'pending_payment'].map((value) => <option key={value} value={value}>{value.replace('_', ' ')}</option>)}</select>
      <select className="border rounded-md bg-background px-3" value={planId} onChange={(event) => setPlanId(event.target.value)}><option value="">All plans</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}</select>
      <Button onClick={() => setGrant(true)}><Plus className="w-4 h-4 mr-2" />Grant subscription</Button>
    </div>
    {rows === undefined ? <div className="flex justify-center py-16"><Loader2 className="animate-spin" /></div> : rows.length === 0 ? <p className="text-center py-12 text-muted-foreground">No subscriptions found.</p> : (
      <div className="border rounded-xl overflow-x-auto"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{['Customer', 'Plan', 'Code', 'Loads', 'Status', 'Branch', 'Expires', ''].map((heading) => <th key={heading} className="text-left p-3">{heading}</th>)}</tr></thead><tbody>
        {rows.map((row) => <tr key={row.id} className="border-t"><td className="p-3">{row.customerName}<div className="text-xs text-muted-foreground">{row.phoneNumber}</div></td><td className="p-3">{row.planName}<div className="text-xs text-muted-foreground">{money(row.planPriceGhs)}</div></td><td className="p-3"><button className="inline-flex gap-1 items-center font-mono" onClick={() => { void navigator.clipboard?.writeText(row.code); toast.success('Code copied'); }}>{row.code}<Copy className="w-3 h-3" /></button></td><td className="p-3">{row.loadsRemaining} / {row.loadsTotal}</td><td className="p-3">{row.status}</td><td className="p-3">{branches.find((branch) => branch.id === row.purchaseBranchId)?.name ?? '—'}</td><td className="p-3">{row.expiresAt ? format(new Date(row.expiresAt), 'd MMM yyyy') : '—'}</td><td className="p-3"><Button variant="ghost" size="sm" onClick={() => setDetailId(row.id)}>Details</Button></td></tr>)}
      </tbody></table></div>
    )}
    {grant && <GrantModal branches={branches} plans={plans} onClose={() => setGrant(false)} onSaved={refreshPurchases} />}
    {detailId && <SubscriptionDetail id={detailId} onClose={() => setDetailId(null)} onSaved={refreshPurchases} />}
  </div>;
}

export default function Subscriptions() {
  const { getToken } = useAuth();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [range, setRange] = useState<{ from: Date; to: Date } | null>(null);
  const [stats, setStats] = useState<{ totalSold: number; activeCount: number; onlineRevenue: number; loadsRedeemed: number }>();
  const [tab, setTab] = useState<'plans' | 'purchases'>('plans');
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await getAdminToken(getToken);
      const params = new URLSearchParams();
      if (branchId) params.set('branchId', branchId);
      if (range) {
        params.set('startDate', String(new Date(range.from).setHours(0, 0, 0, 0)));
        params.set('endDate', String(new Date(range.to).setHours(23, 59, 59, 999)));
      }
      const [branchRows, summary] = await Promise.all([
        fetchApi<Array<Branch>>('/v1/admin/branches/active?limit=200', { token }),
        fetchApi<typeof stats>(`${BASE}/stats?${params}`, { token }),
      ]);
      if (active) { setBranches(branchRows); setStats(summary ?? undefined); }
    })().catch((error: unknown) => { if (active) toast.error(error instanceof Error ? error.message : 'Failed to load subscription overview'); });
    return () => { active = false; };
  }, [getToken, branchId, range, refreshKey]);
  const refreshStats = () => setRefreshKey((current) => current + 1);
  return <div className="space-y-6">
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div><h1 className="text-3xl font-bold">Subscriptions</h1><p className="text-muted-foreground">Manage plans and customer subscriptions.</p></div>
      <div className="flex flex-wrap gap-2">
        <DateRangePicker from={range?.from ?? subDays(new Date(), 29)} to={range?.to ?? new Date()} onChange={(from: Date, to: Date) => setRange({ from, to })} />
        {range && <Button variant="ghost" onClick={() => setRange(null)}>All time</Button>}
        <select className="border rounded-md bg-background px-3" value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">All branches</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select>
      </div>
    </div>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[
      ['Subscriptions sold', stats?.totalSold], ['Active', stats?.activeCount], ['Online revenue', stats ? money(stats.onlineRevenue) : undefined], ['Loads redeemed', stats?.loadsRedeemed],
    ].map(([label, value]) => <div key={String(label)} className="bg-card border rounded-xl p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value ?? '—'}</p></div>)}</div>
    <div className="flex gap-2"><Button variant={tab === 'plans' ? 'default' : 'outline'} onClick={() => setTab('plans')}>Plans</Button><Button variant={tab === 'purchases' ? 'default' : 'outline'} onClick={() => setTab('purchases')}>Purchases</Button></div>
    {tab === 'plans' ? <PlansTab branches={branches} /> : <PurchasesTab branches={branches} branchId={branchId} range={range} refreshStats={refreshStats} />}
  </div>;
}
