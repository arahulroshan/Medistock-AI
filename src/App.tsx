import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  Boxes,
  Cpu,
  Clock,
  ArrowLeftRight,
  ShoppingCart,
  BrainCircuit,
  FileBarChart2,
  Building2,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { api, setSessionToken } from './lib/api.ts';
import { NeonParticles } from './components/NeonParticles.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { InventoryView } from './components/InventoryView.tsx';
import { PredictionsView } from './components/PredictionsView.tsx';
import { ExpiryView } from './components/ExpiryView.tsx';
import { RedistributionView } from './components/RedistributionView.tsx';
import { ProcurementView } from './components/ProcurementView.tsx';
import { AssistantView } from './components/AssistantView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AdminView } from './components/AdminView.tsx';
import type { AuthUser, Facility } from './types.ts';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory Ledger', icon: Boxes },
  { id: 'predictions', label: 'AI Stockout Forecast', icon: Cpu },
  { id: 'expiry', label: 'Expiry Intelligence', icon: Clock },
  { id: 'redistribution', label: 'Smart Redistribution', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Procurement Engine', icon: ShoppingCart },
  { id: 'assistant', label: 'AI Decision Assistant', icon: BrainCircuit },
  { id: 'reports', label: 'Reports & Export', icon: FileBarChart2 },
  { id: 'admin', label: 'Facilities & Users', icon: Building2 },
];

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootLoading, setBootLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [facilityFilter, setFacilityFilter] = useState<number | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Brief animated cyber-healthcare boot transition
  useEffect(() => {
    const timer = setTimeout(() => setBootLoading(false), 550);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!user) return;
    api
      .get<{ facilities: Facility[] }>('/api/facilities')
      .then((res) => setFacilities(res.facilities))
      .catch(() => {});
  }, [user]);

  const handleSignOut = () => {
    setSessionToken(null);
    setUser(null);
    setFacilityFilter(null);
    setActiveTab('dashboard');
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  if (bootLoading) {
    return (
      <div className="min-h-screen bg-[#050D0B] flex flex-col items-center justify-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#00FF9C]/15 border border-[#00FF9C]/60 flex items-center justify-center shadow-[0_0_32px_rgba(0,255,156,0.45)] animate-pulse">
          <ShieldCheck className="w-7 h-7 text-[#00FF9C]" />
        </div>
        <div className="font-display text-lg font-bold text-[#F2FFF8] tracking-tight">
          MediStock AI
        </div>
        <div className="w-48 h-1 rounded-full bg-[#091712] overflow-hidden">
          <div className="h-full w-2/3 bg-gradient-to-r from-[#00FF9C] to-[#FFD700] rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050D0B] text-[#F2FFF8] relative">
      <NeonParticles />

      {!user ? (
        <AuthScreen onAuthenticated={setUser} />
      ) : (
        <div className="relative z-10 min-h-screen flex">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#091712]/95 border-r border-[#00FF9C]/20 backdrop-blur-xl">
            <div className="h-16 px-5 flex items-center gap-3 border-b border-[#00FF9C]/15">
              <div className="w-9 h-9 rounded-xl bg-[#00FF9C]/15 border border-[#00FF9C]/50 flex items-center justify-center shadow-[0_0_16px_rgba(0,255,156,0.3)]">
                <ShieldCheck className="w-5 h-5 text-[#00FF9C]" />
              </div>
              <span className="font-display text-lg font-bold tracking-tight text-[#F2FFF8] whitespace-nowrap">
                MediStock AI
              </span>
            </div>

            <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#00FF9C]/14 text-[#00FF9C] border border-[#00FF9C]/45 shadow-[0_0_18px_rgba(0,255,156,0.2)]'
                        : 'text-[#91ADA0] hover:text-[#F2FFF8] hover:bg-[#0D241D]/60 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#00FF9C] drop-shadow-[0_0_8px_rgba(0,255,156,0.6)]' : ''
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#00FF9C]/15 space-y-3">
              <div className="p-3 rounded-xl bg-[#050D0B] border border-[#00FF9C]/20">
                <div className="text-xs font-semibold text-[#F2FFF8] truncate">{user.fullName}</div>
                <div className="text-[11px] font-mono text-[#FFD700] mt-0.5">{user.role}</div>
                <div className="text-[11px] text-[#91ADA0] truncate mt-0.5">{user.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full neon-btn-secondary py-2 px-3 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-[#FF4D6D]" />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>

          {/* Mobile Drawer */}
          {mobileNavOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-[#050D0B]/80 backdrop-blur-sm"
                onClick={() => setMobileNavOpen(false)}
              />
              <aside className="relative w-72 max-w-[85vw] bg-[#091712] border-r border-[#00FF9C]/25 flex flex-col z-10">
                <div className="h-16 px-5 flex items-center justify-between border-b border-[#00FF9C]/15">
                  <span className="font-display text-lg font-bold text-[#00FF9C]">MediStock AI</span>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="p-1.5 text-[#91ADA0] hover:text-[#F2FFF8] cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                  {NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileNavOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-[#00FF9C]/15 text-[#00FF9C] border border-[#00FF9C]/45'
                            : 'text-[#91ADA0] hover:text-[#F2FFF8]'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
                <div className="p-4 border-t border-[#00FF9C]/15">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full neon-btn-secondary py-2 rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 text-[#FF4D6D]" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* Main Workspace */}
          <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
            <header className="h-16 px-4 sm:px-8 border-b border-[#00FF9C]/18 bg-[#091712]/80 backdrop-blur-xl flex items-center justify-between gap-4 sticky top-0 z-30">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="lg:hidden p-2 rounded-xl bg-[#050D0B] border border-[#00FF9C]/30 text-[#00FF9C] cursor-pointer"
                  aria-label="Open navigation menu"
                >
                  <Menu className="w-4 h-4" />
                </button>
                <h1 className="font-display text-base sm:text-lg font-bold text-[#F2FFF8] truncate">
                  {activeNavMeta.label}
                </h1>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <select
                  aria-label="Global facility scope"
                  value={facilityFilter ?? ''}
                  onChange={(e) => setFacilityFilter(e.target.value ? Number(e.target.value) : null)}
                  className="neon-input rounded-xl px-3 py-1.5 text-xs max-w-[190px] truncate"
                >
                  <option value="">All 5 Facilities</option>
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </header>

            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  {activeTab === 'dashboard' && (
                    <DashboardView facilityFilter={facilityFilter} onNavigate={setActiveTab} />
                  )}
                  {activeTab === 'inventory' && (
                    <InventoryView user={user} facilityFilter={facilityFilter} />
                  )}
                  {activeTab === 'predictions' && (
                    <PredictionsView facilityFilter={facilityFilter} />
                  )}
                  {activeTab === 'expiry' && <ExpiryView facilityFilter={facilityFilter} />}
                  {activeTab === 'redistribution' && <RedistributionView user={user} />}
                  {activeTab === 'procurement' && (
                    <ProcurementView facilityFilter={facilityFilter} />
                  )}
                  {activeTab === 'assistant' && <AssistantView />}
                  {activeTab === 'reports' && <ReportsView />}
                  {activeTab === 'admin' && <AdminView user={user} />}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
