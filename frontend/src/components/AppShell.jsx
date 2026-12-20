import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Building2,
  FileCheck2,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Menu,
  RefreshCw,
  UserCheck,
  X,
} from 'lucide-react';
import { StatusPill } from './StatusPill.jsx';
import { getAdminKey, setAdminKey } from '../api/client.js';

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', subtitle: 'Platform health & capacity', dot: '#5b4fe9', icon: LayoutDashboard },
  { id: 'candidate', label: 'Candidate Portal', subtitle: 'Apply, pay, objections & results', dot: '#15803d', icon: UserCheck },
  { id: 'centres', label: 'Centres & Seats', subtitle: 'District capacity & cancellations', dot: '#d97706', icon: Building2 },
  { id: 'exam', label: 'Exam & Results', subtitle: 'Scans, keys, objections & merit list', dot: '#2563eb', icon: FileCheck2 },
];

function SidebarBody({ activePage, onNavigate, onCloseDrawer, showClose = false }) {
  return (
    <>
      <div>
        <div className="sidebar-brand">
          <div className="brand-icon" aria-hidden="true">
            <GraduationCap size={18} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">ParikshaHub</div>
            <div className="brand-sub">Exam Operations</div>
          </div>
          {showClose && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onCloseDrawer}
              aria-label="Close navigation menu"
              autoFocus
            >
              <X size={16} />
            </button>
          )}
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.id);
                  onCloseDrawer?.();
                }}
              >
                <span
                  className="nav-dot"
                  style={{ background: active ? 'var(--accent)' : item.dot }}
                  aria-hidden="true"
                />
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="avatar-circle" aria-hidden="true">
          PH
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Operations Console</div>
          <div className="muted text-xs">Candidate · Admin</div>
        </div>
      </div>
    </>
  );
}

export function AppShell({ activePage, onNavigate, health, onRefresh, refreshing, children }) {
  const drawerRef = useRef(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [apiKeyDraft, setApiKeyDraft] = useState(getAdminKey);
  const [keySaved, setKeySaved] = useState(false);
  const popoverId = useId();

  const currentNav = NAV_ITEMS.find((n) => n.id === activePage) || NAV_ITEMS[0];

  const openDrawer = () => {
    setDrawerOpen(true);
    drawerRef.current?.showModal();
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    drawerRef.current?.close();
  };

  useEffect(() => {
    const dlg = drawerRef.current;
    if (!dlg) return;
    const onClose = () => setDrawerOpen(false);
    dlg.addEventListener('close', onClose);
    return () => dlg.removeEventListener('close', onClose);
  }, []);

  const saveKey = (e) => {
    e.preventDefault();
    setAdminKey(apiKeyDraft.trim() || 'dev-admin-key');
    setKeySaved(true);
    setTimeout(() => setKeySaved(false), 1800);
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Workspace sidebar">
        <SidebarBody activePage={activePage} onNavigate={onNavigate} />
      </aside>

      <dialog
        ref={drawerRef}
        className="mobile-drawer"
        aria-label="Navigation menu"
        onClick={(e) => {
          if (e.target === drawerRef.current) closeDrawer();
        }}
      >
        <div className="mobile-drawer-panel">
          <SidebarBody
            activePage={activePage}
            onNavigate={onNavigate}
            onCloseDrawer={closeDrawer}
            showClose
          />
        </div>
      </dialog>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-trigger"
              onClick={openDrawer}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 className="topbar-title">{currentNav.label}</h1>
              <div className="topbar-sub">{currentNav.subtitle}</div>
            </div>
          </div>

          <div className="topbar-actions">
            <StatusPill
              status={health.online ? 'LIVE' : 'OFFLINE'}
              label={health.online ? 'Live' : 'Offline'}
              showDot
            />

            <button
              type="button"
              className="btn btn-sm"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh data"
            >
              <RefreshCw size={14} className={refreshing ? 'spin' : ''} aria-hidden="true" />
              <span className="hide-xs">Refresh</span>
            </button>

            <button
              type="button"
              className="btn btn-sm"
              popovertarget={popoverId}
              title="Configure admin API key"
            >
              <KeyRound size={14} aria-hidden="true" />
              <span>Admin Key</span>
            </button>

            <div id={popoverId} popover="auto" className="popover-panel">
              <form onSubmit={saveKey} className="stack">
                <div style={{ fontSize: 13, fontWeight: 700 }}>Admin API Key</div>
                <div className="muted text-xs">Sent as x-api-key for admin operations.</div>
                <input
                  className="input mono"
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  placeholder="dev-admin-key"
                />
                <div className="row-between">
                  <span style={{ fontSize: 12, color: 'var(--green-fg)' }}>
                    {keySaved ? 'Saved' : ''}
                  </span>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save key
                  </button>
                </div>
              </form>
            </div>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
