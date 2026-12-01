'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@clerk/nextjs';
import { fetchApi } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Ticket, Plus, Copy, Trash2, Loader2, X, Building2, Globe } from 'lucide-react';

type DiscountType = 'percentage' | 'fixed' | 'free_wash';
type Branch = { id: string; _id: string; name: string };
type Voucher = {
  id: string;
  _id: string;
  code: string;
  name: string | null;
  branchId: string | null;
  branchName?: string | null;
  discountType: DiscountType;
  discountValue: number;
  maxUsageCount: number | null;
  currentUsageCount: number;
  isActive: boolean;
};
type VoucherForm = {
  code: string;
  name: string;
  discountType: DiscountType;
  discountValue: number | '';
  usageLimit: number | '';
  branchScope: 'all' | 'specific';
  selectedBranchId: string;
};
const emptyForm = (): VoucherForm => ({
  code: '',
  name: '',
  discountType: 'percentage',
  discountValue: 10,
  usageLimit: 100,
  branchScope: 'all',
  selectedBranchId: '',
});

const Vouchers = () => {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<VoucherForm>(emptyForm);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null);
  const [editForm, setEditForm] = useState<VoucherForm | null>(null);
  const [isEditSubmitting, setIsEditSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [vouchers, setVouchers] = useState<Voucher[] | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!isLoaded) return;
    if (!isSignedIn) {
      setVouchers([]);
      setLoadError('Sign in to manage vouchers.');
      return;
    }

    const load = async () => {
      try {
        const token = await getToken();
        if (!token) throw new Error('Unable to get an authentication token');
        const [voucherRows, branchRows] = await Promise.all([
          fetchApi<Voucher[]>('/v1/admin/vouchers?limit=200&offset=0', { token }),
          fetchApi<Branch[]>('/v1/admin/branches?limit=200&offset=0', { token }),
        ]);
        if (active) {
          setVouchers(voucherRows);
          setBranches(branchRows);
          setLoadError(null);
        }
      } catch (error) {
        if (active) {
          setVouchers([]);
          setLoadError(error instanceof Error ? error.message : 'Unable to load vouchers');
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [getToken, isLoaded, isSignedIn, refreshKey]);

  const getBranchName = (branchId: string) => {
    const branch = branches.find((item) => item._id === branchId || item.id === branchId);
    return branch?.name ?? branchId;
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast.success('Code copied!');
  };

  const toggleVoucher = async (voucherId: string, isActive: boolean) => {
    try {
      const token = await getToken();
      if (!token) throw new Error('Unable to get an authentication token');
      await fetchApi(`/v1/admin/vouchers/${encodeURIComponent(voucherId)}`, {
        method: 'PATCH',
        token,
        body: { isActive: !isActive },
      });
      toast.success(`Voucher ${!isActive ? 'enabled' : 'disabled'}`);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update voucher');
    }
  };

  const handleDelete = async (voucherId: string) => {
    if (!confirm("Delete this voucher? This cannot be undone.")) return;
    setDeletingId(voucherId);
    try {
      const token = await getToken();
      if (!token) throw new Error('Unable to get an authentication token');
      await fetchApi(`/v1/admin/vouchers/${encodeURIComponent(voucherId)}`, { method: 'DELETE', token });
      toast.success("Voucher deleted");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to delete voucher");
    } finally {
      setDeletingId(null);
    }
  };

  const openEdit = (voucher: Voucher) => {
    setEditingVoucher(voucher);
    setEditForm({
      code: voucher.code,
      name: voucher.name || "",
      discountType: voucher.discountType,
      discountValue: voucher.discountValue,
      usageLimit: voucher.maxUsageCount ?? '',
      branchScope: voucher.branchId ? 'specific' : 'all',
      selectedBranchId: voucher.branchId ?? '',
    });
  };

  const handleEdit = async () => {
    if (!editingVoucher || !editForm) return;
    if (editForm.discountType !== 'free_wash' && (editForm.discountValue === '' || editForm.discountValue <= 0)) {
      toast.error('Discount value must be greater than 0');
      return;
    }
    if (editForm.usageLimit !== '' && editForm.usageLimit < 1) {
      toast.error('Usage limit must be greater than 0');
      return;
    }
    setIsEditSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Unable to get an authentication token');
      await fetchApi(`/v1/admin/vouchers/${encodeURIComponent(editingVoucher.id)}`, {
        method: 'PATCH',
        token,
        body: {
          name: editForm.name || undefined,
          discountType: editForm.discountType,
          discountValue: editForm.discountType === 'free_wash' ? 1 : Number(editForm.discountValue),
          maxUsageCount: editForm.usageLimit === '' ? undefined : Number(editForm.usageLimit),
          isActive: editingVoucher.isActive,
        },
      });
      toast.success("Voucher updated!");
      setEditingVoucher(null);
      setEditForm(null);
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update voucher");
    } finally {
      setIsEditSubmitting(false);
    }
  };

  const handleCreate = async () => {
    if (!form.code.trim()) { toast.error('Code is required'); return; }
    if (form.discountType !== 'free_wash' && (form.discountValue === '' || form.discountValue <= 0)) { toast.error('Discount value must be greater than 0'); return; }
    if (form.usageLimit === '' || form.usageLimit < 1) { toast.error('Usage limit must be greater than 0'); return; }
    if (form.branchScope === 'specific' && !form.selectedBranchId) { toast.error('Please select a branch'); return; }
    setIsSubmitting(true);
    try {
      const token = await getToken();
      if (!token) throw new Error('Unable to get an authentication token');
      await fetchApi('/v1/admin/vouchers', {
        method: 'POST',
        token,
        body: {
          code: form.code.trim().toUpperCase(),
          name: form.name || undefined,
          discountType: form.discountType,
          discountValue: form.discountType === 'free_wash' ? 1 : Number(form.discountValue),
          maxUsageCount: Number(form.usageLimit),
          branchId: form.branchScope === 'specific' ? form.selectedBranchId : undefined,
        },
      });
      toast.success('Voucher created!');
      setShowAddForm(false);
      setForm(emptyForm());
      setRefreshKey((key) => key + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create voucher');
    } finally {
      setIsSubmitting(false);
    }
  };

  const BranchScopeSelector = ({ scope, branchId, onChange }: { scope: string; branchId: string; onChange: (s: string, b: string) => void }) => (
    <div className="sm:col-span-2">
      <Label>Branch Availability *</Label>
      <div className="flex gap-2 mt-1 mb-2">
        <button
          type="button"
          onClick={() => onChange('all', '')}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${scope === 'all' ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}
        >
          <Globe className="w-4 h-4" />
          All Branches
        </button>
        <button
          type="button"
          onClick={() => onChange('specific', branchId)}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${scope === 'specific' ? 'border-primary bg-primary/10 text-primary font-medium' : 'border-border bg-background text-muted-foreground hover:border-primary/50'}`}
        >
          <Building2 className="w-4 h-4" />
          Specific Branch
        </button>
      </div>
      {scope === 'specific' && (
        <select
          value={branchId}
          onChange={(e) => onChange('specific', e.target.value)}
          className="w-full px-3 py-2 rounded-lg border border-border bg-background text-sm"
        >
          <option value="">Select a branch...</option>
          {branches.map((b) => (
            <option key={b._id} value={b._id}>{b.name}</option>
          ))}
        </select>
      )}
    </div>
  );

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Vouchers</h1>
          <p className="text-sm sm:text-base text-muted-foreground mt-1">Manage promo codes and discounts</p>
        </div>
        <Button onClick={() => setShowAddForm(true)} className="gap-2 w-full sm:w-auto">
          <Plus className="w-4 h-4 shrink-0" />
          <span>Create Voucher</span>
        </Button>
      </div>

      {showAddForm && (
        <div className="bg-card border border-border rounded-xl p-6 mb-8">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-semibold text-lg">New Voucher</h2>
            <button onClick={() => setShowAddForm(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <Label>Code *</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="e.g. FREEWASH" className="mt-1 uppercase" />
            </div>
            <div>
              <Label>Name (optional)</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Welcome Offer" className="mt-1" />
            </div>
            <div>
              <Label>Discount Type *</Label>
              <select value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value as DiscountType })} className="mt-1 w-full px-3 py-2 rounded-lg border border-border bg-background text-sm">
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (GHS)</option>
                <option value="free_wash">Free Wash</option>
              </select>
            </div>
            {form.discountType !== 'free_wash' && (
              <div>
                <Label>{form.discountType === 'percentage' ? 'Percentage (%)' : 'Amount (GHS)'} *</Label>
                <Input type="number" min="0.01" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value === '' ? '' : parseFloat(e.target.value) || 0 })} className="mt-1" placeholder="e.g. 10" />
              </div>
            )}
            <div>
              <Label>Usage Limit *</Label>
              <Input type="number" min="1" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value === '' ? '' : parseInt(e.target.value, 10) || 1 })} className="mt-1" placeholder="e.g. 100" />
            </div>
            <BranchScopeSelector
              scope={form.branchScope}
              branchId={form.selectedBranchId}
              onChange={(s, b) => setForm({ ...form, branchScope: s as any, selectedBranchId: b })}
            />
          </div>
          <div className="flex gap-3 justify-end">
            <Button variant="outline" onClick={() => setShowAddForm(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Create Voucher
            </Button>
          </div>
        </div>
      )}

      {editingVoucher && editForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-card border border-border rounded-xl p-6 w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-semibold text-lg">Edit Voucher</h2>
              <button onClick={() => { setEditingVoucher(null); setEditForm(null); }}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <Label>Code</Label>
                <Input value={editForm.code} disabled className="mt-1 uppercase opacity-60" />
                <p className="text-xs text-muted-foreground mt-1">Code cannot be changed</p>
              </div>
              <div>
                <Label>Name (optional)</Label>
                <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="e.g. Welcome Offer" className="mt-1" />
              </div>
              <div>
                <Label>Discount Type</Label>
                <select value={editForm.discountType} onChange={(e) => {
                  const value = e.target.value;
                  if (value === 'percentage' || value === 'fixed' || value === 'free_wash') {
                    setEditForm({ ...editForm, discountType: value });
                  }
                }} className="mt-1 w-full px-3 py-2 rounded-lg border border-border bg-background text-sm">
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount (GHS)</option>
                  <option value="free_wash">Free Wash</option>
                </select>
              </div>
              {editForm.discountType !== "free_wash" && (
                <div>
                  <Label>{editForm.discountType === "percentage" ? "Percentage (%)" : "Amount (GHS)"}</Label>
                  <Input type="number" min="0.01" value={editForm.discountValue} onChange={(e) => setEditForm({ ...editForm, discountValue: e.target.value === '' ? '' : parseFloat(e.target.value) || 0 })} className="mt-1" placeholder="e.g. 10" />
                </div>
              )}
              <div>
                <Label>Usage Limit</Label>
                <Input type="number" min="1" value={editForm.usageLimit} onChange={(e) => setEditForm({ ...editForm, usageLimit: e.target.value === '' ? '' : parseInt(e.target.value, 10) || 1 })} className="mt-1" placeholder="e.g. 100" />
              </div>
              <p className="sm:col-span-2 text-sm text-muted-foreground">
                Available at: {editingVoucher.branchId ? getBranchName(editingVoucher.branchId) : 'All Branches'}
              </p>
            </div>
            <div className="flex gap-3 justify-end">
              <Button variant="outline" onClick={() => { setEditingVoucher(null); setEditForm(null); }}>Cancel</Button>
              <Button onClick={handleEdit} disabled={isEditSubmitting}>
                {isEditSubmitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {loadError && <p className="mb-4 text-sm text-destructive">{loadError}</p>}

      {vouchers === null ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : vouchers.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <Ticket className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p>No vouchers yet. Create one to get started.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {vouchers.map((voucher) => {
            const branchId = voucher.branchId;
            const isBranchSpecific = branchId !== null;
            return (
              <div key={voucher._id} className={`bg-card rounded-xl border p-6 ${voucher.isActive ? 'border-border' : 'border-border/50 opacity-60'}`}>
                <div className="flex items-start justify-between mb-4">
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                    <Ticket className="w-6 h-6 text-primary" />
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`text-xs px-2 py-1 rounded-full ${voucher.isActive ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-800'}`}>
                      {voucher.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <span className={`text-xs px-2 py-1 rounded-full flex items-center gap-1 ${isBranchSpecific ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-muted text-muted-foreground'}`}>
                      {isBranchSpecific ? <Building2 className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                      {branchId ? getBranchName(branchId) : 'All Branches'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <code className="text-lg font-bold text-foreground bg-muted px-2 py-1 rounded">{voucher.code}</code>
                  <button onClick={() => copyCode(voucher.code)}><Copy className="w-4 h-4 text-muted-foreground hover:text-foreground" /></button>
                </div>
                {voucher.name && <p className="text-xs text-muted-foreground mb-1">{voucher.name}</p>}
                <p className="text-sm text-muted-foreground mb-4">
                  {voucher.discountType === 'percentage' && `${voucher.discountValue}% off`}
                  {voucher.discountType === 'fixed' && `GHS ${voucher.discountValue} off`}
                  {voucher.discountType === 'free_wash' && 'Free wash'}
                </p>
                <div className="pt-4 border-t border-border space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground">
                        {voucher.currentUsageCount} / {voucher.maxUsageCount ?? 'Unlimited'} used
                      </span>
                      {voucher.maxUsageCount && (
                        <span className="text-xs text-muted-foreground">
                          {Math.round((voucher.currentUsageCount / voucher.maxUsageCount) * 100)}%
                        </span>
                      )}
                    </div>
                    {voucher.maxUsageCount && (
                      <div className="w-full bg-muted rounded-full h-1.5">
                        <div className="bg-primary h-1.5 rounded-full transition-all" style={{ width: `${Math.min(100, Math.round((voucher.currentUsageCount / voucher.maxUsageCount) * 100))}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <Button variant="ghost" size="sm" onClick={() => toggleVoucher(voucher.id, voucher.isActive)} className={voucher.isActive ? "text-amber-600 hover:text-amber-700" : "text-green-600 hover:text-green-700"}>
                      {voucher.isActive ? "Disable" : "Enable"}
                    </Button>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openEdit(voucher)} className="text-muted-foreground hover:text-foreground">Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => handleDelete(voucher.id)} disabled={deletingId === voucher.id} className="text-destructive hover:text-destructive">
                        {deletingId === voucher.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Vouchers;
