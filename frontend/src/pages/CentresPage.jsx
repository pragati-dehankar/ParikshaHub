import React, { useMemo, useState } from 'react';
import { api } from '../api/client.js';
import { Notice } from '../components/Notice.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { useRequest } from '../hooks/useRequest.js';

export function CentresPage({ centres, onReloadCentres }) {
  const [districtFilter, setDistrictFilter] = useState('ALL');
  const [newDistrict, setNewDistrict] = useState('Nagpur');
  const [newCapacity, setNewCapacity] = useState('5');
  const [isAccessible, setIsAccessible] = useState(true);
  const createReq = useRequest();
  const cancelReq = useRequest();

  const [lookupAppId, setLookupAppId] = useState('');
  const [allocation, setAllocation] = useState(null);
  const lookupReq = useRequest();

  const districts = useMemo(
    () => Array.from(new Set(centres.map((c) => c.district))).sort(),
    [centres],
  );

  const filtered = useMemo(
    () => (districtFilter === 'ALL' ? centres : centres.filter((c) => c.district === districtFilter)),
    [centres, districtFilter],
  );

  const handleCreateCentre = (e) => {
    e.preventDefault();
    createReq.run(
      () => api.createCentre(newDistrict.trim(), Number(newCapacity), isAccessible),
      (res, setNotice) => {
        setNotice({
          type: 'success',
          text: `Created ${res.data.id} (${res.data.district}, capacity ${res.data.capacity})`,
        });
        onReloadCentres();
      },
    );
  };

  const handleCancelCentre = (id) => {
    cancelReq.run(
      () => api.cancelCentre(id),
      (_, setNotice) => {
        setNotice({ type: 'info', text: `Centre ${id} cancelled; reallocation queued.` });
        onReloadCentres();
      },
    );
  };

  const handleLookupAllocation = (e) => {
    e.preventDefault();
    const id = lookupAppId.trim();
    if (!id) return;
    setAllocation(null);
    lookupReq.run(
      () => api.getAllocation(id),
      (res) => setAllocation(res.data),
    );
  };

  return (
    <>
      <section className="split-grid">
        <div className="card">
          <div className="eyebrow">Administration</div>
          <h2 className="card-title">Add Examination Centre</h2>

          <form onSubmit={handleCreateCentre} className="form-grid">
            <div className="form-grid form-grid-2">
              <label className="field">
                <span className="field-label">District</span>
                <input
                  className="input"
                  required
                  value={newDistrict}
                  onChange={(e) => setNewDistrict(e.target.value)}
                  placeholder="Nagpur"
                />
              </label>

              <label className="field">
                <span className="field-label">Capacity</span>
                <input
                  className="input"
                  type="number"
                  min={1}
                  required
                  value={newCapacity}
                  onChange={(e) => setNewCapacity(e.target.value)}
                />
              </label>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={isAccessible}
                onChange={(e) => setIsAccessible(e.target.checked)}
              />
              <span>Wheelchair / accessibility enabled</span>
            </label>

            <Notice notice={createReq.notice} />

            <div>
              <button type="submit" className="btn btn-primary" disabled={createReq.pending}>
                {createReq.pending ? 'Creating...' : 'Create Centre'}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="eyebrow">Lookup</div>
          <h2 className="card-title">Candidate Allocation</h2>

          <form onSubmit={handleLookupAllocation} className="form-grid">
            <label className="field">
              <span className="field-label">Application ID</span>
              <input
                className="input mono"
                value={lookupAppId}
                onChange={(e) => setLookupAppId(e.target.value)}
                placeholder="Application UUID"
              />
            </label>

            <div>
              <button type="submit" className="btn" disabled={lookupReq.pending}>
                {lookupReq.pending ? 'Checking...' : 'Check Allocation'}
              </button>
            </div>
          </form>

          <Notice notice={lookupReq.notice} />

          {allocation && (
            <div className="alert alert-info row-between" style={{ marginTop: 12 }}>
              <div>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  {allocation.status === 'ALLOCATED'
                    ? `Centre ${allocation.centreId} · Shift ${allocation.shift}`
                    : `Waitlisted (${allocation.reason})`}
                </div>
                <div className="mono">{allocation.applicationId}</div>
              </div>
              <StatusPill status={allocation.status} />
            </div>
          )}
        </div>
      </section>

      <section className="card">
        <div className="filter-row" style={{ marginBottom: 14 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>All Centres ({filtered.length})</h3>
            <div className="muted text-xs">Seat usage &amp; cancellation control</div>
          </div>

          <select
            aria-label="Filter centres by district"
            className={`select-pill ${districtFilter !== 'ALL' ? 'active' : ''}`}
            value={districtFilter}
            onChange={(e) => setDistrictFilter(e.target.value)}
          >
            <option value="ALL">All districts ({centres.length})</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <Notice notice={cancelReq.notice} />

        <div
          className="table-wrapper"
          tabIndex={0}
          role="region"
          aria-labelledby="centres-table-caption"
        >
          <table className="data-table">
            <caption id="centres-table-caption">Examination centres</caption>
            <thead>
              <tr>
                <th>Centre ID</th>
                <th>District</th>
                <th>Accessible</th>
                <th>Filled</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const cancelled = c.status === 'CANCELLED';
                const full = !cancelled && c.filled >= c.capacity;
                return (
                  <tr key={c.id}>
                    <th className="mono">{c.id}</th>
                    <td data-label="District">{c.district}</td>
                    <td data-label="Accessible">{c.isAccessible ? 'Yes' : 'No'}</td>
                    <td data-label="Seats" className="mono">
                      {c.filled} / {c.capacity}
                    </td>
                    <td data-label="Status">
                      <StatusPill
                        status={cancelled ? 'CANCELLED' : full ? 'FULL' : c.status}
                        label={cancelled ? 'Cancelled' : full ? 'Full' : c.status}
                      />
                    </td>
                    <td data-label="Action">
                      {!cancelled && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          disabled={cancelReq.pending}
                          onClick={() => handleCancelCentre(c.id)}
                        >
                          Cancel Centre
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
