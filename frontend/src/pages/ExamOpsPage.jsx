import React, { useState } from 'react';
import { api } from '../api/client.js';
import { Notice } from '../components/Notice.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { useRequest } from '../hooks/useRequest.js';

const CHOICES = ['A', 'B', 'C', 'D'];

export function ExamOpsPage({ reviewScans, onReloadReview }) {
  const [tab, setTab] = useState('scans');

  const [hubId, setHubId] = useState('HUB-01');
  const [barcode, setBarcode] = useState(() => `BC-${Date.now().toString().slice(-5)}`);
  const [shift, setShift] = useState('S1');
  const [fillChoice, setFillChoice] = useState('A');
  const [markUnreadable, setMarkUnreadable] = useState(false);
  const [sheetFile, setSheetFile] = useState(null);
  const uploadReq = useRequest();

  const [lookupBarcode, setLookupBarcode] = useState('');
  const [scanResult, setScanResult] = useState(null);
  const scanReq = useRequest();

  const [resolvingId, setResolvingId] = useState('');
  const resolveReq = useRequest();

  const [keyShift, setKeyShift] = useState('S1');
  const [keyFill, setKeyFill] = useState('A');
  const [dropFirstQ, setDropFirstQ] = useState(false);
  const [keyReason, setKeyReason] = useState('');
  const [activeKey, setActiveKey] = useState(null);
  const keyReq = useRequest();

  const [scoreBarcode, setScoreBarcode] = useState('');
  const [scoreData, setScoreData] = useState(null);
  const scoreReq = useRequest();

  const [objections, setObjections] = useState([]);
  const objListReq = useRequest();
  const [attAppId, setAttAppId] = useState('');
  const [attBarcode, setAttBarcode] = useState('');
  const [attShift, setAttShift] = useState('S1');
  const [attCentre, setAttCentre] = useState('NAG-1');
  const [attPresent, setAttPresent] = useState(true);
  const attReq = useRequest();

  const [resultNote, setResultNote] = useState('');
  const [meritData, setMeritData] = useState(null);
  const resultReq = useRequest();

  const handleUploadScan = (e) => {
    e.preventDefault();
    const fd = new FormData();
    fd.append('hubId', hubId.trim());
    fd.append('barcode', barcode.trim());
    if (sheetFile) {
      fd.append('sheet', sheetFile);
    } else {
      const payload = {
        barcode: barcode.trim(),
        shift: shift.trim(),
        unreadable: markUnreadable,
        answers: Array(150).fill(fillChoice),
      };
      fd.append(
        'sheet',
        new Blob([JSON.stringify(payload)], { type: 'application/json' }),
        `${barcode.trim()}.json`,
      );
    }

    uploadReq.run(
      () => api.uploadScan(fd),
      (res, setNotice) => {
        setNotice({ type: 'success', text: `${res.message}: ${res.data.barcode} (${res.data.status})` });
        setLookupBarcode(res.data.barcode);
        setScoreBarcode(res.data.barcode);
        onReloadReview();
      },
    );
  };

  const handleLookupScan = (e) => {
    e.preventDefault();
    const code = lookupBarcode.trim();
    if (!code) return;
    setScanResult(null);
    scanReq.run(
      () => api.getScan(code),
      (res) => setScanResult(res.data),
    );
  };

  const handleResolve = (sheet) => {
    setResolvingId(sheet.id);
    resolveReq
      .run(
        () => api.resolveScan(sheet.id, sheet.shift || 'S1', Array(150).fill('A')),
        (_, setNotice) => {
          setNotice({ type: 'success', text: `Resolved ${sheet.barcode}.` });
          onReloadReview();
        },
      )
      .finally(() => setResolvingId(''));
  };

  const handlePublishKey = (e) => {
    e.preventDefault();
    const answers = Array(150).fill(keyFill);
    if (dropFirstQ) answers[0] = '*';
    keyReq.run(
      () => api.publishKey(keyShift.trim(), answers, keyReason.trim()),
      (res, setNotice) => {
        setActiveKey(res.data);
        setNotice({ type: 'success', text: `Published key v${res.data.version} for ${res.data.shift}.` });
      },
    );
  };

  const handleLoadKey = () => {
    keyReq.run(
      () => api.getKey(keyShift.trim()),
      (res) => setActiveKey(res.data),
    );
  };

  const handleNormalize = () => {
    keyReq.run(
      () => api.normalizeScores(),
      (res, setNotice) => setNotice({ type: 'success', text: `Normalized ${res.data.updated} score(s).` }),
    );
  };

  const handleScoreLookup = (e) => {
    e.preventDefault();
    const code = scoreBarcode.trim();
    if (!code) return;
    setScoreData(null);
    scoreReq.run(
      () => api.getScore(code),
      (res) => setScoreData(res.data),
    );
  };

  const loadObjections = () => {
    objListReq.run(
      () => api.listObjections(),
      (res) => setObjections(res.data || []),
    );
  };

  const resolveObj = (id, decision) => {
    objListReq.run(
      () => api.resolveObjection(id, decision),
      (_, setNotice) => {
        setNotice({ type: 'success', text: `Objection ${decision}.` });
        loadObjections();
      },
    );
  };

  const handleRecordAttendance = (e) => {
    e.preventDefault();
    attReq.run(
      () =>
        api.recordAttendance({
          applicationId: attAppId.trim(),
          barcode: attBarcode.trim(),
          shift: attShift.trim(),
          centreId: attCentre.trim(),
          present: attPresent,
        }),
      (res, setNotice) => setNotice({ type: 'success', text: `Attendance recorded (${res.data.present ? 'Present' : 'Absent'}).` }),
    );
  };

  const handlePublishResults = () => {
    resultReq.run(
      () => api.publishResults(resultNote.trim()),
      (res, setNotice) => {
        setMeritData({ revision: res.data.publication.revision, total: res.data.entries.length, entries: res.data.entries });
        setNotice({ type: 'success', text: `Published revision ${res.data.publication.revision} (${res.data.entries.length} entries).` });
      },
    );
  };

  const handleRebuildResults = () => {
    resultReq.run(
      () => api.rebuildResults(),
      (res, setNotice) => {
        setMeritData({ revision: res.data.publication.revision, total: res.data.entries.length, entries: res.data.entries });
        setNotice({ type: 'success', text: `Rebuilt merit list at revision ${res.data.publication.revision}.` });
      },
    );
  };

  const handleLoadMeritList = () => {
    resultReq.run(
      () => api.getMeritList(),
      (res) => setMeritData(res.data),
    );
  };

  return (
    <>
      <div className="tablist" role="tablist" aria-label="Exam operations">
        <button type="button" role="tab" aria-selected={tab === 'scans'} className="tab-btn" onClick={() => setTab('scans')}>
          Scans &amp; Review ({reviewScans.length})
        </button>
        <button type="button" role="tab" aria-selected={tab === 'keys'} className="tab-btn" onClick={() => setTab('keys')}>
          Answer Keys &amp; Scores
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'objections'}
          className="tab-btn"
          onClick={() => {
            setTab('objections');
            loadObjections();
          }}
        >
          Objections &amp; Attendance
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'results'}
          className="tab-btn"
          onClick={() => {
            setTab('results');
            handleLoadMeritList();
          }}
        >
          Results &amp; Merit List
        </button>
      </div>

      {tab === 'scans' && (
        <>
          <section className="split-grid">
            <div className="card">
              <h3 className="card-title">Upload OMR Sheet</h3>
              <form onSubmit={handleUploadScan} className="form-grid">
                <div className="form-grid form-grid-3">
                  <label className="field">
                    <span className="field-label">Hub ID</span>
                    <input className="input" required value={hubId} onChange={(e) => setHubId(e.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">Barcode</span>
                    <input className="input mono" required value={barcode} onChange={(e) => setBarcode(e.target.value)} />
                  </label>
                  <label className="field">
                    <span className="field-label">Shift</span>
                    <input className="input" value={shift} onChange={(e) => setShift(e.target.value)} />
                  </label>
                </div>

                <div className="form-grid form-grid-2">
                  <label className="field">
                    <span className="field-label">Generated Answers (when no file)</span>
                    <select className="input" value={fillChoice} onChange={(e) => setFillChoice(e.target.value)}>
                      {CHOICES.map((c) => (
                        <option key={c} value={c}>
                          All {c} (150 Qs)
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span className="field-label">OMR JSON File (optional)</span>
                    <input className="input" type="file" accept=".json,application/json" onChange={(e) => setSheetFile(e.target.files?.[0] || null)} />
                  </label>
                </div>

                <label className="checkbox-row">
                  <input type="checkbox" checked={markUnreadable} onChange={(e) => setMarkUnreadable(e.target.checked)} />
                  <span>Flag sheet as unreadable</span>
                </label>

                <Notice notice={uploadReq.notice} />

                <div>
                  <button type="submit" className="btn btn-primary" disabled={uploadReq.pending}>
                    {uploadReq.pending ? 'Uploading...' : 'Upload OMR Scan'}
                  </button>
                </div>
              </form>
            </div>

            <div className="card">
              <h3 className="card-title">Sheet Lookup</h3>
              <form onSubmit={handleLookupScan} className="form-grid">
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input className="input mono" aria-label="Scan barcode" value={lookupBarcode} onChange={(e) => setLookupBarcode(e.target.value)} placeholder="Barcode" />
                  <button type="submit" className="btn" disabled={scanReq.pending}>Lookup</button>
                </div>
                <Notice notice={scanReq.notice} />
                {scanResult && (
                  <div className="kpi-card">
                    <div className="bar-head">
                      <strong className="mono">{scanResult.barcode}</strong>
                      <StatusPill status={scanResult.status} />
                    </div>
                    <div className="muted text-sm">Hub: {scanResult.hubId} · Shift: {scanResult.shift || '—'}</div>
                    {scanResult.reviewReason && <div className="text-sm text-danger">Reason: {scanResult.reviewReason}</div>}
                  </div>
                )}
              </form>
            </div>
          </section>

          <section className="card">
            <div className="filter-row" style={{ marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16 }}>Manual Review Queue ({reviewScans.length})</h3>
                <div className="muted text-xs">Sheets requiring verification</div>
              </div>
              <button type="button" className="btn btn-sm" onClick={onReloadReview}>Refresh Queue</button>
            </div>

            <Notice notice={resolveReq.notice} />

            {reviewScans.length === 0 ? (
              <div className="muted text-sm">No sheets waiting for manual review.</div>
            ) : (
              <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="review-queue-caption">
                <table className="data-table">
                  <caption id="review-queue-caption">Sheets flagged for manual review</caption>
                  <thead>
                    <tr>
                      <th>Barcode</th>
                      <th>Hub</th>
                      <th>Reason</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reviewScans.map((s) => (
                      <tr key={s.id}>
                        <th className="mono">{s.barcode}</th>
                        <td data-label="Hub">{s.hubId}</td>
                        <td data-label="Reason">{s.reviewReason || 'Needs review'}</td>
                        <td data-label="Status"><StatusPill status={s.status} /></td>
                        <td data-label="Action">
                          <button type="button" className="btn btn-sm btn-primary" disabled={resolvingId === s.id} onClick={() => handleResolve(s)}>
                            {resolvingId === s.id ? 'Resolving...' : 'Resolve (S1, A)'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'keys' && (
        <section className="split-grid">
          <div className="card">
            <h3 className="card-title">Answer Key Management</h3>
            <form onSubmit={handlePublishKey} className="form-grid">
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span className="field-label">Shift</span>
                  <input className="input" required value={keyShift} onChange={(e) => setKeyShift(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Answers (150 Qs)</span>
                  <select className="input" value={keyFill} onChange={(e) => setKeyFill(e.target.value)}>
                    {CHOICES.map((c) => (
                      <option key={c} value={c}>All {c}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                <span className="field-label">Revision Reason (optional)</span>
                <input className="input" value={keyReason} onChange={(e) => setKeyReason(e.target.value)} placeholder="Q1 dropped after objection review" />
              </label>

              <label className="checkbox-row">
                <input type="checkbox" checked={dropFirstQ} onChange={(e) => setDropFirstQ(e.target.checked)} />
                <span>Drop Q1 (`*`)</span>
              </label>

              <Notice notice={keyReq.notice} />

              <div className="row">
                <button type="submit" className="btn btn-primary" disabled={keyReq.pending}>Publish Key</button>
                <button type="button" className="btn" onClick={handleLoadKey}>Load Active Key</button>
                <button type="button" className="btn" onClick={handleNormalize}>Normalize Scores</button>
              </div>

              {activeKey && (
                <div className="kpi-card">
                  <div className="bar-head">
                    <strong>Shift {activeKey.shift} · v{activeKey.version}</strong>
                    <StatusPill status="ACTIVE" label="Active" />
                  </div>
                  <div className="muted text-sm">
                    {activeKey.reason || 'Provisional key'} · Preview:{' '}
                    <span className="mono">{activeKey.answers?.slice(0, 5).join(', ')}</span>
                  </div>
                </div>
              )}
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">Evaluated Score</h3>
            <form onSubmit={handleScoreLookup} className="form-grid">
              <label className="field">
                <span className="field-label">Barcode</span>
                <input className="input mono" value={scoreBarcode} onChange={(e) => setScoreBarcode(e.target.value)} placeholder="Sheet barcode" />
              </label>
              <div>
                <button type="submit" className="btn btn-primary" disabled={scoreReq.pending}>
                  {scoreReq.pending ? 'Loading...' : 'Get Score'}
                </button>
              </div>
              <Notice notice={scoreReq.notice} />
              {scoreData && (
                <div className="kpi-card">
                  <div className="bar-head">
                    <strong className="mono">{scoreData.barcode}</strong>
                    <StatusPill status="READY" label={`Key v${scoreData.keyVersion}`} />
                  </div>
                  <div style={{ fontSize: 14 }}>
                    Raw Marks: <strong>{scoreData.rawMarks}</strong>
                    {scoreData.normalized != null && (
                      <> · Normalized: <strong>{Number(scoreData.normalized).toFixed(2)}</strong></>
                    )}
                  </div>
                  <div className="muted text-sm">
                    Correct: {scoreData.correct} · Wrong: {scoreData.wrong} · Shift: {scoreData.shift}
                  </div>
                </div>
              )}
            </form>
          </div>
        </section>
      )}

      {tab === 'objections' && (
        <section className="split-grid">
          <div className="card">
            <div className="filter-row" style={{ marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Submitted Objections ({objections.length})</h3>
              <button type="button" className="btn btn-sm" onClick={loadObjections}>Refresh</button>
            </div>
            <Notice notice={objListReq.notice} />
            {objections.length === 0 ? (
              <div className="muted text-sm">No objections yet.</div>
            ) : (
              <div className="stack">
                {objections.map((o) => (
                  <div key={o.id} className="kpi-card">
                    <div className="bar-head">
                      <strong>Q{o.questionNo} ({o.shift}) → {o.proposedAns}</strong>
                      <StatusPill status={o.status} />
                    </div>
                    <div className="muted text-sm">{o.reason}</div>
                    {o.status === 'SUBMITTED' && (
                      <div className="row">
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => resolveObj(o.id, 'ACCEPTED')}>
                          Accept &amp; Refund
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => resolveObj(o.id, 'REJECTED')}>
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="card-title">Record Attendance (Hub / Late Sync)</h3>
            <form onSubmit={handleRecordAttendance} className="form-grid">
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span className="field-label">Application ID</span>
                  <input className="input mono" required value={attAppId} onChange={(e) => setAttAppId(e.target.value)} placeholder="Application UUID" />
                </label>
                <label className="field">
                  <span className="field-label">Barcode</span>
                  <input className="input mono" required value={attBarcode} onChange={(e) => setAttBarcode(e.target.value)} placeholder="BC-1001" />
                </label>
              </div>
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span className="field-label">Shift</span>
                  <input className="input" required value={attShift} onChange={(e) => setAttShift(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Centre ID</span>
                  <input className="input mono" required value={attCentre} onChange={(e) => setAttCentre(e.target.value)} />
                </label>
              </div>
              <label className="checkbox-row">
                <input type="checkbox" checked={attPresent} onChange={(e) => setAttPresent(e.target.checked)} />
                <span>Candidate Present</span>
              </label>
              <Notice notice={attReq.notice} />
              <div>
                <button type="submit" className="btn btn-primary" disabled={attReq.pending}>Record Attendance</button>
              </div>
            </form>
          </div>
        </section>
      )}

      {tab === 'results' && (
        <section className="card">
          <div className="filter-row" style={{ marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>
                Merit List {meritData ? `(Revision ${meritData.revision} · ${meritData.total} entries)` : ''}
              </h3>
              <div className="muted text-xs">Served from Redis read model with PostgreSQL fallback</div>
            </div>
            <div className="row">
              <input
                className="input"
                style={{ width: 200, minHeight: 34 }}
                value={resultNote}
                onChange={(e) => setResultNote(e.target.value)}
                placeholder="Revision note (optional)"
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={handlePublishResults} disabled={resultReq.pending}>
                Publish Revision
              </button>
              <button type="button" className="btn btn-sm" onClick={handleRebuildResults} disabled={resultReq.pending}>
                Rebuild from History
              </button>
            </div>
          </div>

          <Notice notice={resultReq.notice} />

          {meritData?.entries?.length ? (
            <div className="table-wrapper" tabIndex={0} role="region" aria-labelledby="merit-table-caption">
              <table className="data-table">
                <caption id="merit-table-caption">Published merit list</caption>
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Application / Barcode</th>
                    <th>Shift</th>
                    <th>Raw</th>
                    <th>Normalized</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {meritData.entries.map((m) => (
                    <tr key={m.applicationId}>
                      <th>#{m.rank}</th>
                      <td data-label="Candidate" className="mono">{m.applicationId}</td>
                      <td data-label="Shift">{m.shift}</td>
                      <td data-label="Raw" className="mono">{m.rawMarks}</td>
                      <td data-label="Normalized" className="mono">{m.normalized}</td>
                      <td data-label="Status"><StatusPill status={m.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="muted text-sm">No published merit entries yet.</div>
          )}
        </section>
      )}
    </>
  );
}
