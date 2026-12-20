import React, { useMemo, useState } from 'react';
import { Download, Info, Upload } from 'lucide-react';
import { api } from '../api/client.js';
import { Notice } from '../components/Notice.jsx';
import { StatusPill } from '../components/StatusPill.jsx';
import { useRequest } from '../hooks/useRequest.js';

const RECENT_KEY = 'parikshahub.recentApps';

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

export function CandidatePage({ centres }) {
  const [tab, setTab] = useState('apply');
  const [showInfo, setShowInfo] = useState(false);
  const [recentApps, setRecentApps] = useState(loadRecent);
  const [activeAppId, setActiveAppId] = useState(() => loadRecent()[0]?.id || '');

  const districtOptions = useMemo(() => {
    const base = ['Nagpur', 'Pune', 'Thane', 'Chandrapur'];
    for (const c of centres) {
      if (!base.includes(c.district)) base.push(c.district);
    }
    return base;
  }, [centres]);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [prefs, setPrefs] = useState(['Nagpur', 'Pune', 'Thane']);
  const [needsAccessibility, setNeedsAccessibility] = useState(false);
  const [feeWaiver, setFeeWaiver] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [regResult, setRegResult] = useState(null);
  const regReq = useRequest();

  const [payment, setPayment] = useState(null);
  const payReq = useRequest();

  const [trackedApp, setTrackedApp] = useState(null);
  const [trackedAlloc, setTrackedAlloc] = useState(null);
  const trackReq = useRequest();

  const [newPhoto, setNewPhoto] = useState(null);
  const photoReq = useRequest();

  const [cardStatus, setCardStatus] = useState(null);
  const cardReq = useRequest();

  const [barcode, setBarcode] = useState('');
  const [score, setScore] = useState(null);
  const [merit, setMerit] = useState(null);
  const scoreReq = useRequest();

  const [objBarcode, setObjBarcode] = useState('');
  const [objShift, setObjShift] = useState('S1');
  const [objQNo, setObjQNo] = useState('1');
  const [objAns, setObjAns] = useState('*');
  const [objReason, setObjReason] = useState('');
  const [objRes, setObjRes] = useState(null);
  const objReq = useRequest();

  const rememberApp = (app) => {
    const next = [
      { id: app.id, name: app.name, email: app.email },
      ...recentApps.filter((x) => x.id !== app.id),
    ].slice(0, 5);
    setRecentApps(next);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setActiveAppId(app.id);
  };

  const setPrefAt = (idx, value) => {
    setPrefs((prev) => prev.map((v, i) => (i === idx ? value : v)));
  };

  const handleRegister = (e) => {
    e.preventDefault();
    if (!photoFile) {
      regReq.setNotice({ type: 'error', text: 'Select a photo (JPG, PNG, or WebP).' });
      return;
    }
    setRegResult(null);
    const fd = new FormData();
    fd.append('name', name.trim());
    fd.append('email', email.trim());
    fd.append('districtPrefs', prefs.join(','));
    fd.append('needsAccessibility', String(needsAccessibility));
    fd.append('feeWaiver', String(feeWaiver));
    fd.append('photo', photoFile);

    regReq.run(
      () => api.registerApplication(fd),
      (res) => {
        setRegResult(res.data);
        rememberApp(res.data);
      },
    );
  };

  const handleInitiatePayment = () => {
    const id = activeAppId.trim();
    if (!id) return;
    payReq.run(
      () => api.initiatePayment(id),
      (res, setNotice) => {
        setPayment(res.data);
        setNotice({ type: 'info', text: `Transaction ${res.data.gatewayTxnId} (${res.data.status}).` });
      },
    );
  };

  const handleSendCallbacks = (count) => {
    if (!payment?.gatewayTxnId) return;
    payReq.run(
      async () => {
        const results = await Promise.all(
          Array.from({ length: count }, () => api.sendGatewayCallback(payment.gatewayTxnId, 'SUCCESS')),
        );
        const updated = await api.getPayment(payment.id);
        return { results, updated: updated.data };
      },
      ({ results, updated }, setNotice) => {
        const processed = results.filter((r) => r.data.result === 'processed').length;
        setPayment(updated);
        setNotice({
          type: 'success',
          text: `Sent ${count} callback(s), processed ${processed}. Status: ${updated.status}.`,
        });
      },
    );
  };

  const handleTrack = (idOverride) => {
    const id = (idOverride ?? activeAppId).trim();
    if (!id) return;
    setTrackedApp(null);
    setTrackedAlloc(null);
    trackReq.run(async () => {
      const appRes = await api.getApplication(id);
      setTrackedApp(appRes.data);
      try {
        const allocRes = await api.getAllocation(id);
        setTrackedAlloc(allocRes.data);
      } catch {
        setTrackedAlloc(null);
      }
    });
  };

  const handleUpdatePhoto = (e) => {
    e.preventDefault();
    const id = activeAppId.trim();
    if (!id || !newPhoto) return;
    const fd = new FormData();
    fd.append('photo', newPhoto);
    photoReq.run(
      () => api.updatePhoto(id, fd),
      (res, setNotice) => {
        setTrackedApp(res.data);
        setNotice({ type: 'success', text: `Updated photo to v${res.data.photoVersion}.` });
      },
    );
  };

  const handleDownloadAdmitCard = () => {
    const id = activeAppId.trim();
    if (!id) return;
    setCardStatus(null);
    cardReq.run(
      () => api.downloadAdmitCard(id),
      (res) => {
        if (res.pdf) {
          setCardStatus(res.cardStatus);
          const url = URL.createObjectURL(res.pdf);
          const a = document.createElement('a');
          a.href = url;
          a.download = `admit-card-${id}.pdf`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
        } else {
          setCardStatus(res.data?.status || 'PENDING');
        }
      },
    );
  };

  const handleLookupScoreAndResult = (e) => {
    e.preventDefault();
    setScore(null);
    setMerit(null);
    scoreReq.run(async () => {
      if (barcode.trim()) {
        const s = await api.getScore(barcode.trim());
        setScore(s.data);
      }
      if (activeAppId.trim()) {
        try {
          const m = await api.getCandidateResult(activeAppId.trim());
          setMerit(m.data);
        } catch {
          setMerit(null);
        }
      }
    });
  };

  const handleSubmitObjection = (e) => {
    e.preventDefault();
    if (!activeAppId.trim()) return;
    objReq.run(
      () =>
        api.submitObjection({
          applicationId: activeAppId.trim(),
          barcode: objBarcode.trim(),
          shift: objShift.trim(),
          questionNo: Number(objQNo),
          proposedAns: objAns,
          reason: objReason.trim(),
        }),
      (res, setNotice) => {
        setObjRes(res.data);
        setNotice({ type: 'info', text: res.message });
      },
    );
  };

  const handlePayObjection = () => {
    if (!objRes?.payment?.gatewayTxnId) return;
    objReq.run(
      async () => {
        await api.sendGatewayCallback(objRes.payment.gatewayTxnId, 'SUCCESS');
        const p = await api.getPayment(objRes.payment.id);
        return p.data;
      },
      (p, setNotice) => {
        setObjRes((prev) => ({ ...prev, payment: p }));
        setNotice({ type: 'success', text: `Objection fee payment ${p.status}.` });
      },
    );
  };

  return (
    <>
      <section className="card hero-card">
        <div>
          <div className="eyebrow">Candidate Services</div>
          <h2 className="hero-heading">Candidate Portal</h2>
          <p className="hero-desc">
            Apply, pay fee, download admit card, file objections, and check results.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setShowInfo((v) => !v)}
          aria-label="Workflow details"
        >
          <Info size={16} />
        </button>
      </section>

      {showInfo && (
        <div className="alert alert-info">
          Register → Pay ₹500 (or Fee Waiver) → Allocation → Admit card PDF → Exam &amp; Objections →
          Final Result.
        </div>
      )}

      <div className="tablist" role="tablist" aria-label="Candidate sections">
        <button type="button" role="tab" aria-selected={tab === 'apply'} className="tab-btn" onClick={() => setTab('apply')}>
          Register &amp; Pay
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'track'}
          className="tab-btn"
          onClick={() => {
            setTab('track');
            if (activeAppId) handleTrack(activeAppId);
          }}
        >
          Track &amp; Photo
        </button>
        <button type="button" role="tab" aria-selected={tab === 'card'} className="tab-btn" onClick={() => setTab('card')}>
          Admit Card &amp; Result
        </button>
        <button type="button" role="tab" aria-selected={tab === 'objection'} className="tab-btn" onClick={() => setTab('objection')}>
          Objections (₹100)
        </button>
      </div>

      {recentApps.length > 0 && (
        <div className="filter-row">
          <span className="muted text-sm">Recent:</span>
          <div className="row">
            {recentApps.map((app) => (
              <button
                key={app.id}
                type="button"
                className={`select-pill chip ${activeAppId === app.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveAppId(app.id);
                  if (tab === 'track') handleTrack(app.id);
                }}
              >
                {app.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'apply' && (
        <section className="split-grid">
          <div className="card">
            <h3 className="card-title">1. Candidate Registration</h3>
            <form onSubmit={handleRegister} className="form-grid">
              <div className="form-grid form-grid-2">
                <label className="field">
                  <span className="field-label">Full Name</span>
                  <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Asha Kulkarni" />
                </label>
                <label className="field">
                  <span className="field-label">Email</span>
                  <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="asha@example.com" />
                </label>
              </div>

              <div className="form-grid form-grid-3">
                {prefs.map((val, i) => (
                  <label key={i} className="field">
                    <span className="field-label">Preference {i + 1}</span>
                    <select className="input" value={val} onChange={(e) => setPrefAt(i, e.target.value)}>
                      {districtOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <label className="field">
                <span className="field-label">Photo (JPG, PNG, or WebP)</span>
                <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhotoFile(e.target.files?.[0] || null)} />
              </label>

              <div className="form-grid form-grid-2">
                <label className="checkbox-row">
                  <input type="checkbox" checked={needsAccessibility} onChange={(e) => setNeedsAccessibility(e.target.checked)} />
                  <span>Accessibility support</span>
                </label>
                <label className="checkbox-row">
                  <input type="checkbox" checked={feeWaiver} onChange={(e) => setFeeWaiver(e.target.checked)} />
                  <span>Fee waiver</span>
                </label>
              </div>

              <Notice notice={regReq.notice} />

              {regResult && (
                <div className="alert alert-success row-between">
                  <div>
                    <div style={{ fontWeight: 700 }}>Application Saved</div>
                    <div className="mono">{regResult.id}</div>
                  </div>
                  <StatusPill status={regResult.status} />
                </div>
              )}

              <div>
                <button type="submit" className="btn btn-primary" disabled={regReq.pending}>
                  <Upload size={15} />
                  <span>{regReq.pending ? 'Submitting...' : 'Submit Application'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="card">
            <h3 className="card-title">2. Fee Payment (₹500)</h3>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Application ID</span>
                <input className="input mono" value={activeAppId} onChange={(e) => setActiveAppId(e.target.value)} placeholder="Application UUID" />
              </label>

              <div className="row">
                <button type="button" className="btn btn-primary" disabled={payReq.pending || !activeAppId.trim()} onClick={handleInitiatePayment}>
                  {payReq.pending ? 'Processing...' : 'Initiate ₹500 Payment'}
                </button>

                {payment?.status === 'PENDING' && (
                  <button type="button" className="btn" disabled={payReq.pending} onClick={() => handleSendCallbacks(3)}>
                    Trigger 3x Callback
                  </button>
                )}
              </div>

              <Notice notice={payReq.notice} />

              {payment && (
                <div className="kpi-card">
                  <div className="bar-head">
                    <span className="field-label">Payment</span>
                    <StatusPill status={payment.status} />
                  </div>
                  <div className="mono">ID: {payment.id}</div>
                  <div className="mono muted">Txn: {payment.gatewayTxnId}</div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {tab === 'track' && (
        <section className="split-grid">
          <div className="card">
            <h3 className="card-title">Application &amp; Allocation</h3>
            <div className="form-grid">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input mono" aria-label="Application ID" value={activeAppId} onChange={(e) => setActiveAppId(e.target.value)} placeholder="Application UUID" />
                <button type="button" className="btn btn-primary" disabled={trackReq.pending || !activeAppId.trim()} onClick={() => handleTrack()}>
                  {trackReq.pending ? 'Loading...' : 'Track'}
                </button>
              </div>

              <Notice notice={trackReq.notice} />

              {trackedApp && (
                <div className="kpi-card">
                  <div className="bar-head">
                    <strong>{trackedApp.name}</strong>
                    <StatusPill status={trackedApp.status} />
                  </div>
                  <div className="muted text-sm">{trackedApp.email} · Photo v{trackedApp.photoVersion}</div>
                  <div className="muted text-sm">Preferences: {trackedApp.districtPrefs?.join(' → ')}</div>
                  {trackedAlloc ? (
                    <div className="alert alert-success row-between" style={{ marginTop: 6 }}>
                      <span>
                        {trackedAlloc.status === 'ALLOCATED'
                          ? `Centre ${trackedAlloc.centreId} (Shift ${trackedAlloc.shift})`
                          : `Waitlisted: ${trackedAlloc.reason}`}
                      </span>
                      <StatusPill status={trackedAlloc.status} />
                    </div>
                  ) : (
                    <div className="alert alert-info" style={{ marginTop: 6 }}>Pending allocation.</div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Update Photo</h3>
            <p className="muted text-sm" style={{ marginTop: 0 }}>
              Bumps <span className="mono">photoVersion</span> and queues card regeneration.
            </p>
            <form onSubmit={handleUpdatePhoto} className="form-grid">
              <input className="input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setNewPhoto(e.target.files?.[0] || null)} />
              <Notice notice={photoReq.notice} />
              <div>
                <button type="submit" className="btn" disabled={photoReq.pending || !activeAppId.trim() || !newPhoto}>
                  {photoReq.pending ? 'Uploading...' : 'Upload Photo'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      {tab === 'card' && (
        <section className="split-grid">
          <div className="card">
            <h3 className="card-title">Admit Card</h3>
            <div className="form-grid">
              <label className="field">
                <span className="field-label">Application ID</span>
                <input className="input mono" value={activeAppId} onChange={(e) => setActiveAppId(e.target.value)} placeholder="Application UUID" />
              </label>

              <div>
                <button type="button" className="btn btn-primary" disabled={cardReq.pending || !activeAppId.trim()} onClick={handleDownloadAdmitCard}>
                  <Download size={15} />
                  <span>{cardReq.pending ? 'Downloading...' : 'Download Admit Card'}</span>
                </button>
              </div>

              {cardStatus && (
                <div className="alert alert-info row-between">
                  <span>Admit Card Status</span>
                  <StatusPill status={cardStatus} />
                </div>
              )}
              <Notice notice={cardReq.notice} />
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Score &amp; Merit Rank</h3>
            <form onSubmit={handleLookupScoreAndResult} className="form-grid">
              <label className="field">
                <span className="field-label">OMR Barcode (optional)</span>
                <input className="input mono" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="BC-1001" />
              </label>

              <div>
                <button type="submit" className="btn" disabled={scoreReq.pending}>
                  {scoreReq.pending ? 'Checking...' : 'Check Score & Result'}
                </button>
              </div>

              <Notice notice={scoreReq.notice} />

              {score && (
                <div className="kpi-card">
                  <div className="bar-head">
                    <strong>Shift {score.shift} · Key v{score.keyVersion}</strong>
                    <StatusPill status="READY" label={`${score.rawMarks} raw`} />
                  </div>
                  <div className="text-sm">
                    Correct: <strong>{score.correct}</strong> · Wrong: <strong>{score.wrong}</strong>
                    {score.normalized != null && (
                      <> · Normalized: <strong>{Number(score.normalized).toFixed(2)}</strong></>
                    )}
                  </div>
                </div>
              )}

              {merit && (
                <div className="alert alert-success row-between">
                  <div>
                    <strong>Merit Rank #{merit.rank}</strong> (Rev {merit.revision}) · Normalized{' '}
                    {merit.normalized}
                  </div>
                  <StatusPill status={merit.status} />
                </div>
              )}
            </form>
          </div>
        </section>
      )}

      {tab === 'objection' && (
        <section className="card">
          <h3 className="card-title">Challenge Answer Key (₹100 per question)</h3>
          <form onSubmit={handleSubmitObjection} className="form-grid">
            <div className="form-grid form-grid-2">
              <label className="field">
                <span className="field-label">Application ID</span>
                <input className="input mono" required value={activeAppId} onChange={(e) => setActiveAppId(e.target.value)} placeholder="Application UUID" />
              </label>
              <label className="field">
                <span className="field-label">Sheet Barcode</span>
                <input className="input mono" required value={objBarcode} onChange={(e) => setObjBarcode(e.target.value)} placeholder="BC-1001" />
              </label>
            </div>

            <div className="form-grid form-grid-3">
              <label className="field">
                <span className="field-label">Shift</span>
                <input className="input" required value={objShift} onChange={(e) => setObjShift(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Question No (1-150)</span>
                <input className="input" type="number" min={1} max={150} required value={objQNo} onChange={(e) => setObjQNo(e.target.value)} />
              </label>
              <label className="field">
                <span className="field-label">Proposed Answer</span>
                <select className="input" value={objAns} onChange={(e) => setObjAns(e.target.value)}>
                  {['A', 'B', 'C', 'D', '*'].map((c) => (
                    <option key={c} value={c}>
                      {c === '*' ? '* (Drop question)' : c}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="field">
              <span className="field-label">Justification</span>
              <input className="input" required value={objReason} onChange={(e) => setObjReason(e.target.value)} placeholder="Explain answer discrepancy" />
            </label>

            <Notice notice={objReq.notice} />

            <div className="row">
              <button type="submit" className="btn btn-primary" disabled={objReq.pending}>
                Submit Objection (₹100)
              </button>
              {objRes?.payment?.status === 'PENDING' && (
                <button type="button" className="btn" disabled={objReq.pending} onClick={handlePayObjection}>
                  Confirm ₹100 Payment
                </button>
              )}
            </div>

            {objRes?.objection && (
              <div className="kpi-card">
                <div className="bar-head">
                  <strong className="mono">{objRes.objection.id}</strong>
                  <StatusPill status={objRes.objection.status} />
                </div>
                <div className="muted text-sm">
                  Q{objRes.objection.questionNo} ({objRes.objection.shift}) → {objRes.objection.proposedAns} ·
                  Payment: {objRes.payment?.status}
                </div>
              </div>
            )}
          </form>
        </section>
      )}
    </>
  );
}
