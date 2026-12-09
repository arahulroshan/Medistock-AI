import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, TrendingUp } from 'lucide-react';

type BadgeVariant =
  | 'CRITICAL'
  | 'WARNING'
  | 'NORMAL'
  | 'SURPLUS'
  | 'EXPIRED'
  | 'pending'
  | 'approved'
  | 'completed'
  | 'rejected'
  | 'ordered'
  | 'delivered'
  | 'IMMEDIATE'
  | 'SOON'
  | 'PLANNED'
  | 'HIGH'
  | 'MEDIUM';

export function StatusBadge({ status }: { status: BadgeVariant | string }) {
  const norm = status.toUpperCase();

  if (norm === 'CRITICAL' || norm === 'EXPIRED' || norm === 'IMMEDIATE' || norm === 'REJECTED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide bg-[#FF4D6D]/14 text-[#FF4D6D] border border-[#FF4D6D]/45 shadow-[0_0_12px_rgba(255,77,109,0.22)] whitespace-nowrap shrink-0">
        <ShieldAlert className="w-3 h-3" />
        <span>{norm}</span>
      </span>
    );
  }

  if (norm === 'WARNING' || norm === 'PENDING' || norm === 'SOON' || norm === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide bg-[#FFD700]/12 text-[#FFD700] border border-[#FFD700]/45 shadow-[0_0_12px_rgba(255,215,0,0.18)] whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3 h-3" />
        <span>{norm}</span>
      </span>
    );
  }

  if (norm === 'SURPLUS' || norm === 'APPROVED' || norm === 'COMPLETED' || norm === 'DELIVERED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide bg-[#00FF9C]/14 text-[#00FF9C] border border-[#00FF9C]/45 shadow-[0_0_12px_rgba(0,255,156,0.2)] whitespace-nowrap shrink-0">
        {norm === 'SURPLUS' ? <TrendingUp className="w-3 h-3" /> : <CheckCircle2 className="w-3 h-3" />}
        <span>{norm}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold tracking-wide bg-[#00D9A6]/12 text-[#00D9A6] border border-[#00D9A6]/38 shadow-[0_0_10px_rgba(0,217,166,0.15)] whitespace-nowrap shrink-0">
      <Clock className="w-3 h-3" />
      <span>{norm}</span>
    </span>
  );
}
