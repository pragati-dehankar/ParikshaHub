import React from 'react';

const TONE_MAP = {
  LIVE: 'pill-green',
  ACTIVE: 'pill-green',
  ELIGIBLE: 'pill-green',
  ALLOCATED: 'pill-green',
  READY: 'pill-green',
  SUCCESS: 'pill-green',
  ACCEPTED: 'pill-green',
  SENT: 'pill-green',
  QUALIFIED: 'pill-green',

  FEE_PENDING: 'pill-amber',
  PENDING: 'pill-amber',
  REGENERATING: 'pill-amber',
  WAITLISTED: 'pill-amber',
  SUBMITTED: 'pill-indigo',
  UPLOADED: 'pill-indigo',
  FALLBACK_SENT: 'pill-amber',

  MANUAL_REVIEW: 'pill-red',
  FAILED: 'pill-red',
  REJECTED: 'pill-red',
  CANCELLED: 'pill-red',
  OFFLINE: 'pill-red',
  FULL: 'pill-red',
  REFUNDED: 'pill-indigo',
};

export function StatusPill({ status, label, showDot = false }) {
  const key = String(status || '').toUpperCase();
  const tone = TONE_MAP[key] || 'pill-neutral';
  return (
    <span className={`pill ${tone}`}>
      {showDot && <span className="status-dot" aria-hidden="true" />}
      {label ?? status}
    </span>
  );
}
