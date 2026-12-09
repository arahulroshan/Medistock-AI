import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, X, AlertCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import { StatusBadge } from './StatusBadge.tsx';
import type { AuthUser, Facility, InventoryItem, Medicine } from '../types.ts';

interface InventoryViewProps {
  user: AuthUser;
  facilityFilter: number | null;
}

export function InventoryView({ user, facilityFilter }: InventoryViewProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [localFacility, setLocalFacility] = useState<string>(facilityFilter ? String(facilityFilter) : 'ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [medicineMode, setMedicineMode] = useState<'existing' | 'new'>('existing');
  const [medicineId, setMedicineId] = useState('');
  const [newMedCode, setNewMedCode] = useState('');
  const [newMedName, setNewMedName] = useState('');
  const [newMedCategory, setNewMedCategory] = useState('Antibiotics');
  const [newMedUnit, setNewMedUnit] = useState('Vials');
  const [newMedCost, setNewMedCost] = useState('15');
  const [newMedCold, setNewMedCold] = useState(false);

  const [formFacilityId, setFormFacilityId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [availableQuantity, setAvailableQuantity] = useState('');
  const [minSafetyStock, setMinSafetyStock] = useState('');
  const [dailyAvgConsumption, setDailyAvgConsumption] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [supplier, setSupplier] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('5');

  useEffect(() => {
    setLocalFacility(facilityFilter ? String(facilityFilter) : 'ALL');
  }, [facilityFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{
        items: InventoryItem[];
        medicines: Medicine[];
        facilities: Facility[];
      }>('/api/inventory');
      setItems(res.items);
      setMedicines(res.medicines);
      setFacilities(res.facilities);
      if (res.medicines.length && !medicineId) setMedicineId(String(res.medicines[0].id));
      if (res.facilities.length && !formFacilityId) setFormFacilityId(String(res.facilities[0].id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load inventory.');
    } finally {
      setLoading(false);
    }
  }, [medicineId, formFacilityId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const categories = useMemo(() => {
    const set = new Set(items.map((i) => i.category));
    return ['ALL', ...Array.from(set).sort()];
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (localFacility !== 'ALL' && item.facility_id !== Number(localFacility)) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${item.medicine_code} ${item.medicine_name} ${item.batch_number} ${item.facility_name} ${item.supplier} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, localFacility, categoryFilter, statusFilter, search]);

  const openAddModal = () => {
    setEditingItem(null);
    setMedicineMode('existing');
    setFormError(null);
    if (medicines[0]) {
      setMedicineId(String(medicines[0].id));
      setSupplier(medicines[0].supplier);
      setLeadTimeDays(String(medicines[0].lead_time_days));
    }
    if (facilities[0]) setFormFacilityId(String(facilities[0].id));
    setBatchNumber(`B26-${Math.floor(1000 + Math.random() * 9000)}`);
    setAvailableQuantity('120');
    setMinSafetyStock('30');
    setDailyAvgConsumption('5');
    const nextYear = new Date();
    nextYear.setUTCDate(nextYear.getUTCDate() + 240);
    setExpiryDate(nextYear.toISOString().slice(0, 10));
    setModalOpen(true);
  };

  const openEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setFormError(null);
    setMedicineMode('existing');
    setMedicineId(String(item.medicine_id));
    setFormFacilityId(String(item.facility_id));
    setBatchNumber(item.batch_number);
    setAvailableQuantity(String(item.available_quantity));
    setMinSafetyStock(String(item.min_safety_stock));
    setDailyAvgConsumption(String(item.daily_avg_consumption));
    setExpiryDate(item.expiry_date);
    setSupplier(item.supplier);
    setLeadTimeDays(String(item.lead_time_days));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const qty = Number(availableQuantity);
    const safety = Number(minSafetyStock);
    const avg = Number(dailyAvgConsumption);
    const lead = Number(leadTimeDays);

    if (qty < 0 || safety < 0 || avg <= 0 || lead < 1) {
      setFormError('Quantity and safety stock must be >= 0; consumption and lead time must be > 0.');
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        await api.put(`/api/inventory/${editingItem.id}`, {
          batchNumber,
          availableQuantity: qty,
          minSafetyStock: safety,
          dailyAvgConsumption: avg,
          expiryDate,
          supplier,
          leadTimeDays: lead,
        });
      } else {
        await api.post('/api/inventory', {
          medicineId: medicineMode === 'existing' ? Number(medicineId) : undefined,
          newMedicine:
            medicineMode === 'new'
              ? {
                  medicineCode: newMedCode,
                  name: newMedName,
                  category: newMedCategory,
                  unit: newMedUnit,
                  unitCost: Number(newMedCost),
                  requiresColdChain: newMedCold,
                }
              : undefined,
          facilityId: Number(formFacilityId),
          batchNumber,
          availableQuantity: qty,
          minSafetyStock: safety,
          dailyAvgConsumption: avg,
          expiryDate,
          supplier,
          leadTimeDays: lead,
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save inventory batch.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: InventoryItem) => {
    try {
      await api.delete(`/api/inventory/${item.id}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete batch.');
    }
  };

  const canDelete = user.role === 'Administrator' || user.role === 'Hospital Manager';

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="neon-panel-static rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
          <div className="relative">
            <Search className="w-4 h-4 text-[#91ADA0] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine, ID, batch..."
              className="w-full neon-input rounded-xl pl-10 pr-3 py-2 text-sm"
            />
          </div>

          <select
            value={localFacility}
            onChange={(e) => setLocalFacility(e.target.value)}
            className="neon-input rounded-xl px-3 py-2 text-sm"
          >
            <option value="ALL">All Facilities ({facilities.length})</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="neon-input rounded-xl px-3 py-2 text-sm"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Categories' : c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="neon-input rounded-xl px-3 py-2 text-sm"
          >
            <option value="ALL">All Stock Statuses</option>
            <option value="CRITICAL">Critical Low Stock</option>
            <option value="WARNING">Warning</option>
            <option value="EXPIRED">Expired Quarantine</option>
            <option value="NORMAL">Normal</option>
            <option value="SURPLUS">Surplus</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="neon-btn-primary px-4 py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Batch</span>
        </button>
      </div>

      {error && (
        <div className="neon-panel-critical rounded-xl p-4 text-xs text-[#FF4D6D] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Inventory Table */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex items-center justify-between">
          <div className="text-sm font-semibold text-[#F2FFF8]">
            Tracked Medicine Batches
          </div>
          <div className="text-xs font-mono text-[#91ADA0]">
            Showing {filteredItems.length} of {items.length} batches
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0] bg-[#050D0B]/60">
                <th className="py-3 px-4">Medicine ID & Name</th>
                <th className="py-3 px-4">Batch</th>
                <th className="py-3 px-4">Facility</th>
                <th className="py-3 px-4 text-right">Available / Safety</th>
                <th className="py-3 px-4 text-right">Daily Avg</th>
                <th className="py-3 px-4">Expiry</th>
                <th className="py-3 px-4">Supplier & Lead</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#91ADA0]">
                    Loading live inventory ledger...
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#91ADA0]">
                    No medicine batches match your active filters.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const pct = Math.min(
                    100,
                    Math.round((item.available_quantity / Math.max(1, item.min_safety_stock * 2)) * 100)
                  );
                  const barColor =
                    item.status === 'CRITICAL' || item.status === 'EXPIRED'
                      ? 'bg-[#FF4D6D]'
                      : item.status === 'WARNING'
                      ? 'bg-[#FFD700]'
                      : 'bg-[#00FF9C]';
                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[#00FF9C]/5 transition-colors ${
                        item.status === 'CRITICAL' || item.status === 'EXPIRED'
                          ? 'bg-[#FF4D6D]/5'
                          : ''
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#F2FFF8]">{item.medicine_name}</div>
                        <div className="text-[11px] text-[#91ADA0] font-mono">
                          {item.medicine_code} · {item.category}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#00D9A6]">{item.batch_number}</td>
                      <td className="py-3.5 px-4 text-[#F2FFF8]">{item.facility_name}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-mono font-semibold text-[#F2FFF8]">
                          {item.available_quantity} / {item.min_safety_stock} {item.unit}
                        </div>
                        <div className="w-24 h-1.5 rounded-full bg-[#050D0B] ml-auto mt-1 overflow-hidden">
                          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[#91ADA0]">
                        {item.daily_avg_consumption}/day
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-[#F2FFF8]">{item.expiry_date}</div>
                        <div
                          className={`text-[11px] font-mono ${
                            item.daysToExpiry < 0
                              ? 'text-[#FF4D6D]'
                              : item.daysToExpiry <= 60
                              ? 'text-[#FFD700]'
                              : 'text-[#91ADA0]'
                          }`}
                        >
                          {item.daysToExpiry < 0
                            ? `Expired ${Math.abs(item.daysToExpiry)}d ago`
                            : `${item.daysToExpiry}d left`}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-[#F2FFF8]">{item.supplier}</div>
                        <div className="text-[11px] font-mono text-[#91ADA0]">
                          {item.lead_time_days}d lead
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit Batch"
                            className="p-1.5 rounded-lg bg-[#050D0B] border border-[#00D9A6]/30 text-[#00D9A6] hover:border-[#00FF9C] hover:text-[#00FF9C] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              title="Delete Batch"
                              className="p-1.5 rounded-lg bg-[#050D0B] border border-[#FF4D6D]/30 text-[#FF4D6D] hover:bg-[#FF4D6D]/15 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Batch Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#050D0B]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl neon-panel-static rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-[#F2FFF8]">
                {editingItem ? `Edit Batch ${editingItem.batch_number}` : 'Add Medicine Batch'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#91ADA0] hover:text-[#F2FFF8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-xl bg-[#FF4D6D]/12 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              {!editingItem && (
                <>
                  <div className="flex gap-2 p-1 rounded-xl bg-[#050D0B] border border-[#00FF9C]/20">
                    <button
                      type="button"
                      onClick={() => setMedicineMode('existing')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        medicineMode === 'existing'
                          ? 'bg-[#00FF9C] text-[#050D0B]'
                          : 'text-[#91ADA0]'
                      }`}
                    >
                      Existing Medicine
                    </button>
                    <button
                      type="button"
                      onClick={() => setMedicineMode('new')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        medicineMode === 'new'
                          ? 'bg-[#00FF9C] text-[#050D0B]'
                          : 'text-[#91ADA0]'
                      }`}
                    >
                      Register New Medicine
                    </button>
                  </div>

                  {medicineMode === 'existing' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Medicine</label>
                        <select
                          value={medicineId}
                          onChange={(e) => {
                            setMedicineId(e.target.value);
                            const m = medicines.find((x) => x.id === Number(e.target.value));
                            if (m) {
                              setSupplier(m.supplier);
                              setLeadTimeDays(String(m.lead_time_days));
                            }
                          }}
                          className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                        >
                          {medicines.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.medicine_code} — {m.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Facility</label>
                        <select
                          value={formFacilityId}
                          onChange={(e) => setFormFacilityId(e.target.value)}
                          className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                        >
                          {facilities.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Medicine Code</label>
                        <input
                          required
                          value={newMedCode}
                          onChange={(e) => setNewMedCode(e.target.value)}
                          placeholder="MED-140"
                          className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Medicine Name</label>
                        <input
                          required
                          value={newMedName}
                          onChange={(e) => setNewMedName(e.target.value)}
                          placeholder="Cefepime 2g IV"
                          className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Category</label>
                        <input
                          required
                          value={newMedCategory}
                          onChange={(e) => setNewMedCategory(e.target.value)}
                          className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#91ADA0] mb-1">Unit & Cost ($)</label>
                        <div className="flex gap-2">
                          <input
                            required
                            value={newMedUnit}
                            onChange={(e) => setNewMedUnit(e.target.value)}
                            className="w-1/2 neon-input rounded-xl px-3 py-2 text-sm"
                          />
                          <input
                            type="number"
                            step="0.1"
                            min="0.5"
                            required
                            value={newMedCost}
                            onChange={(e) => setNewMedCost(e.target.value)}
                            className="w-1/2 neon-input rounded-xl px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-2 flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 text-xs text-[#F2FFF8] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newMedCold}
                            onChange={(e) => setNewMedCold(e.target.checked)}
                            className="accent-[#00FF9C]"
                          />
                          <span>Requires Cold-Chain Logistics</span>
                        </label>
                        <select
                          value={formFacilityId}
                          onChange={(e) => setFormFacilityId(e.target.value)}
                          className="neon-input rounded-xl px-3 py-1.5 text-xs"
                        >
                          {facilities.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Batch Number</label>
                  <input
                    required
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Expiry Date</label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Available Quantity</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={availableQuantity}
                    onChange={(e) => setAvailableQuantity(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Minimum Safety Stock</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={minSafetyStock}
                    onChange={(e) => setMinSafetyStock(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Daily Avg Consumption</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.2"
                    required
                    value={dailyAvgConsumption}
                    onChange={(e) => setDailyAvgConsumption(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={leadTimeDays}
                    onChange={(e) => setLeadTimeDays(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Supplier</label>
                <input
                  required
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="neon-btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="neon-btn-primary px-5 py-2 rounded-xl text-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Add Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
