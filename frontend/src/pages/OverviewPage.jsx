import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, GraduationCap, Info } from 'lucide-react';
import { StatusPill } from '../components/StatusPill.jsx';

export function OverviewPage({ centres, reviewScans, health, onNavigate }) {
  const [district, setDistrict] = useState('ALL');
  const [showNote, setShowNote] = useState(false);

  const districts = useMemo(
    () => Array.from(new Set(centres.map((c) => c.district))).sort(),
    [centres],
  );

  const visible = useMemo(
    () => (district === 'ALL' ? centres : centres.filter((c) => c.district === district)),
    [centres, district],
  );

  const totals = useMemo(() => {
    const active = centres.filter((c) => c.status !== 'CANCELLED');
    const capacity = active.reduce((sum, c) => sum + c.capacity, 0);
    const filled = active.reduce((sum, c) => sum + c.filled, 0);
    const fullCount = active.filter((c) => c.filled >= c.capacity).length;
    const pct = capacity ? Math.round((filled / capacity) * 100) : 0;
    return { capacity, filled, available: Math.max(0, capacity - filled), fullCount, pct };
  }, [centres]);

  return (
    <>
      <section className="card hero-card">
        <div>
          <div className="eyebrow">ParikshaHub</div>
          <h2 className="hero-heading">Examination Operations</h2>
          <p className="hero-desc">
            Seat allocation, candidate registration, OMR review, objections, and results.
          </p>
        </div>
        <div className="hero-badge-icon" aria-hidden="true">
          <GraduationCap size={22} />
        </div>
      </section>

      <section className="kpi-grid" aria-label="Key metrics">
        <div className="kpi-card">
          <div className="kpi-label">Exam Centres</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{centres.length}</span>
            <StatusPill status="ACTIVE" label={`${districts.length} districts`} />
          </div>
          <div className="kpi-sub">{totals.fullCount} at capacity</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Seats Allocated</div>
          <div className="kpi-value-row">
            <span className="kpi-value">
              {totals.filled} / {totals.capacity}
            </span>
          </div>
          <div className="kpi-sub">{totals.pct}% occupied</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Seats Available</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{totals.available}</span>
            <StatusPill
              status={totals.available > 0 ? 'ELIGIBLE' : 'FULL'}
              label={totals.available > 0 ? 'Open' : 'Full'}
            />
          </div>
          <div className="kpi-sub">Across active centres</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">Manual Review</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{reviewScans.length}</span>
            <StatusPill
              status={reviewScans.length > 0 ? 'MANUAL_REVIEW' : 'READY'}
              label={reviewScans.length > 0 ? 'Pending' : 'Clear'}
            />
          </div>
          <div className="kpi-sub">Flagged OMR sheets</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">API Status</div>
          <div className="kpi-value-row">
            <span className="kpi-value" style={{ fontSize: 18 }}>
              {health.online ? 'Healthy' : 'Offline'}
            </span>
            <StatusPill
              status={health.online ? 'LIVE' : 'OFFLINE'}
              label={health.service || 'api'}
              showDot
            />
          </div>
          <div className="kpi-sub">PostgreSQL &amp; storage</div>
        </div>
      </section>

      <section className="card">
        <div className="eyebrow">Action Queue</div>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Workflows</div>
        <div className="muted text-sm" style={{ marginTop: 3 }}>
          Jump directly to pending queues or candidate services.
        </div>

        <div className="brief-grid">
          <button type="button" className="brief-tile" onClick={() => onNavigate('exam')}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Manual Review &amp; Results</div>
              <div className="muted text-xs">Scans, objections, merit list</div>
            </div>
            <div className="row">
              <StatusPill
                status={reviewScans.length > 0 ? 'MANUAL_REVIEW' : 'UPLOADED'}
                label={String(reviewScans.length)}
              />
              <ChevronRight size={16} className="muted" />
            </div>
          </button>

          <button type="button" className="brief-tile" onClick={() => onNavigate('centres')}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Centres &amp; Seats</div>
              <div className="muted text-xs">Manage centres and allocations</div>
            </div>
            <div className="row">
              <StatusPill status="UPLOADED" label={String(centres.length)} />
              <ChevronRight size={16} className="muted" />
            </div>
          </button>

          <button type="button" className="brief-tile" onClick={() => onNavigate('candidate')}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>Candidate Portal</div>
              <div className="muted text-xs">Apply, pay, objections, admit card</div>
            </div>
            <div className="row">
              <StatusPill status="ELIGIBLE" label="Open" />
              <ChevronRight size={16} className="muted" />
            </div>
          </button>
        </div>

        <button type="button" className="btn-link" onClick={() => setShowNote((s) => !s)}>
          {showNote ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          <Info size={13} />
          <span>About event processing</span>
        </button>

        {showNote && (
          <div className="alert alert-info" style={{ marginTop: 10 }}>
            Allocation, admit cards, OMR scoring, refunds, and notifications are processed via the
            transactional outbox and BullMQ workers.
          </div>
        )}
      </section>

      <section className="split-grid">
        <div className="card">
          <div className="filter-row" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 15.5 }}>Centre Capacity</h3>
              <div className="muted text-xs">Filled vs total capacity</div>
            </div>
            <select
              aria-label="Filter centres by district"
              className={`select-pill ${district !== 'ALL' ? 'active' : ''}`}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
            >
              <option value="ALL">All districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="stack">
            {visible.length === 0 ? (
              <div className="muted text-sm">No centres found.</div>
            ) : (
              visible.map((c) => {
                const ratio = c.capacity > 0 ? Math.min(100, (c.filled / c.capacity) * 100) : 0;
                const cancelled = c.status === 'CANCELLED';
                const full = !cancelled && c.filled >= c.capacity;
                const color = cancelled
                  ? '#9ca3af'
                  : full
                    ? 'var(--red-fg)'
                    : ratio >= 70
                      ? '#d97706'
                      : 'var(--accent)';
                return (
                  <div key={c.id} className="bar-item">
                    <div className="bar-head">
                      <div className="row">
                        <strong>{c.id}</strong>
                        <span className="muted text-xs">{c.district}</span>
                        {cancelled && <StatusPill status="CANCELLED" label="Cancelled" />}
                        {full && <StatusPill status="FULL" label="Full" />}
                      </div>
                      <span className="mono">
                        {c.filled} / {c.capacity}
                      </span>
                    </div>
                    <div className="bar-track" aria-hidden="true">
                      <div className="bar-fill" style={{ width: `${ratio}%`, background: color }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">Centres</h3>
          <div
            className="table-wrapper"
            tabIndex={0}
            role="region"
            aria-labelledby="overview-centres-caption"
          >
            <table className="data-table">
              <caption id="overview-centres-caption">Examination centres</caption>
              <thead>
                <tr>
                  <th>Centre</th>
                  <th>District</th>
                  <th>Filled</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((c) => (
                  <tr key={c.id}>
                    <th>{c.id}</th>
                    <td data-label="District">{c.district}</td>
                    <td data-label="Seats" className="mono">
                      {c.filled} / {c.capacity}
                    </td>
                    <td data-label="Status">
                      <StatusPill
                        status={
                          c.status === 'CANCELLED'
                            ? 'CANCELLED'
                            : c.filled >= c.capacity
                              ? 'FULL'
                              : c.status
                        }
                        label={
                          c.status === 'CANCELLED'
                            ? 'Cancelled'
                            : c.filled >= c.capacity
                              ? 'Full'
                              : c.status
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
}
