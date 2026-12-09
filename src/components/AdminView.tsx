import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Users, Plus, Snowflake, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AuthUser, Facility, UserAccount, UserRole } from '../types.ts';

interface AdminViewProps {
  user: AuthUser;
}

export function AdminView({ user }: AdminViewProps) {
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [facilityCode, setFacilityCode] = useState('');
  const [name, setName] = useState('');
  const [region, setRegion] = useState('');
  const [facilityType, setFacilityType] = useState('Regional Medical Center');
  const [bedCapacity, setBedCapacity] = useState('240');
  const [coldChainEnabled, setColdChainEnabled] = useState(true);
  const [contactEmail, setContactEmail] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [facRes, usrRes] = await Promise.all([
        api.get<{ facilities: Facility[] }>('/api/facilities'),
        api.get<{ users: UserAccount[] }>('/api/users'),
      ]);
      setFacilities(facRes.facilities);
      setUsers(usrRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load facilities and users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddFacility = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMsg(null);
    try {
      await api.post('/api/facilities', {
        facilityCode,
        name,
        region,
        facilityType,
        bedCapacity: Number(bedCapacity),
        coldChainEnabled,
        contactEmail,
      });
      setModalOpen(false);
      setFacilityCode('');
      setName('');
      setRegion('');
      setContactEmail('');
      setMsg('New healthcare facility registered.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register facility.');
    }
  };

  const handleRoleUpdate = async (userId: number, role: UserRole, isActive: boolean) => {
    setError(null);
    setMsg(null);
    try {
      await api.patch(`/api/users/${userId}/role`, { role, isActive });
      setMsg('User role and access status updated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user role.');
    }
  };

  const isAdmin = user.role === 'Administrator';
  const canAddFacility = user.role === 'Administrator' || user.role === 'Hospital Manager';

  return (
    <div className="space-y-6">
      {msg && <div className="neon-panel rounded-xl p-4 text-xs text-[#00FF9C]">{msg}</div>}
      {error && (
        <div className="neon-panel-critical rounded-xl p-4 text-xs text-[#FF4D6D]">{error}</div>
      )}

      {/* Facility Network */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Building2 className="w-5 h-5 text-[#00FF9C]" />
            <h2 className="font-display text-lg font-bold text-[#F2FFF8]">
              Healthcare Facility Network
            </h2>
          </div>
          {canAddFacility && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="neon-btn-primary px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Facility</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {loading ? (
            <div className="neon-panel-static rounded-2xl p-6 text-xs text-[#91ADA0]">
              Loading healthcare facilities...
            </div>
          ) : (
            facilities.map((f) => (
              <div key={f.id} className="neon-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs text-[#00D9A6]">{f.facility_code}</div>
                    <h3 className="font-display text-base font-bold text-[#F2FFF8] mt-0.5">
                      {f.name}
                    </h3>
                    <div className="text-xs text-[#91ADA0]">{f.facility_type}</div>
                  </div>
                  {f.cold_chain_enabled === 1 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#00FF9C]">
                      <Snowflake className="w-3.5 h-3.5" />
                      <span>Cold-Chain</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#00FF9C]/15 text-xs">
                  <div>
                    <div className="text-[11px] text-[#91ADA0]">Beds</div>
                    <div className="font-mono font-bold text-[#F2FFF8]">{f.bed_capacity}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#91ADA0]">Batches</div>
                    <div className="font-mono font-bold text-[#00D9A6]">{f.batch_count ?? 0}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#91ADA0]">Stock Units</div>
                    <div className="font-mono font-bold text-[#00FF9C]">
                      {(f.total_units ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="text-[11px] text-[#91ADA0] truncate">
                  {f.region} · {f.contact_email}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Role-Based Access Control Table */}
      <div className="neon-panel-static rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#00FF9C]/15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-[#FFD700]" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#F2FFF8]">
                Role-Based User Management
              </h3>
              <p className="text-xs text-[#91ADA0]">
                {isAdmin
                  ? 'Assign roles and manage account activation across the supply network.'
                  : 'Read-only directory (Administrator role required to modify permissions).'}
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/15 text-[11px] font-medium text-[#91ADA0] bg-[#050D0B]/60">
                <th className="py-3 px-4">Name & Email</th>
                <th className="py-3 px-4">Assigned Facility</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00FF9C]/10 text-xs">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-[#00FF9C]/5">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{u.full_name}</div>
                    <div className="text-[11px] font-mono text-[#91ADA0]">{u.email}</div>
                  </td>
                  <td className="py-3.5 px-4 text-[#F2FFF8]">
                    {u.facility_name ?? 'All Network Facilities'}
                  </td>
                  <td className="py-3.5 px-4">
                    {isAdmin && u.id !== user.id ? (
                      <select
                        value={u.role}
                        onChange={(e) =>
                          handleRoleUpdate(u.id, e.target.value as UserRole, u.is_active === 1)
                        }
                        className="neon-input rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="Administrator">Administrator</option>
                        <option value="Hospital Manager">Hospital Manager</option>
                        <option value="Inventory Officer">Inventory Officer</option>
                      </select>
                    ) : (
                      <span className="font-mono text-[#00FF9C]">{u.role}</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4">
                    {isAdmin && u.id !== user.id ? (
                      <button
                        type="button"
                        onClick={() => handleRoleUpdate(u.id, u.role, u.is_active !== 1)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          u.is_active === 1
                            ? 'bg-[#00FF9C]/15 text-[#00FF9C] border border-[#00FF9C]/40'
                            : 'bg-[#FF4D6D]/15 text-[#FF4D6D] border border-[#FF4D6D]/40'
                        }`}
                      >
                        {u.is_active === 1 ? 'Active' : 'Inactive'}
                      </button>
                    ) : (
                      <span className="font-mono text-[#00D9A6]">
                        {u.is_active === 1 ? 'Active' : 'Inactive'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#050D0B]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md neon-panel-static rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#F2FFF8]">
                Register Healthcare Facility
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 text-[#91ADA0] hover:text-[#F2FFF8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddFacility} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Facility Code</label>
                  <input
                    required
                    value={facilityCode}
                    onChange={(e) => setFacilityCode(e.target.value)}
                    placeholder="FAC-06"
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Bed Capacity</label>
                  <input
                    type="number"
                    min="10"
                    required
                    value={bedCapacity}
                    onChange={(e) => setBedCapacity(e.target.value)}
                    className="w-full neon-input rounded-xl px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Facility Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Valley Heart Institute"
                  className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Region</label>
                <input
                  required
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="South Bay Medical Sector"
                  className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Facility Type</label>
                <input
                  required
                  value={facilityType}
                  onChange={(e) => setFacilityType(e.target.value)}
                  className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Logistics Contact Email</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="pharmacy@valleyheart.med"
                  className="w-full neon-input rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-[#F2FFF8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={coldChainEnabled}
                  onChange={(e) => setColdChainEnabled(e.target.checked)}
                  className="accent-[#00FF9C]"
                />
                <span>Cold-Chain Certified Storage</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="neon-btn-secondary px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button type="submit" className="neon-btn-primary px-4 py-2 rounded-xl text-xs cursor-pointer">
                  Save Facility
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
