import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import { AppShell } from './components/AppShell.jsx';
import { OverviewPage } from './pages/OverviewPage.jsx';
import { CandidatePage } from './pages/CandidatePage.jsx';
import { CentresPage } from './pages/CentresPage.jsx';
import { ExamOpsPage } from './pages/ExamOpsPage.jsx';

export default function App() {
  const [page, setPage] = useState('overview');
  const [health, setHealth] = useState({ online: false, service: 'checking' });
  const [centres, setCentres] = useState([]);
  const [reviewScans, setReviewScans] = useState([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      const res = await api.health();
      setHealth({ online: Boolean(res?.ok), service: res?.service || 'all' });
    } catch {
      setHealth({ online: false, service: 'offline' });
    }
  }, []);

  const loadCentres = useCallback(async () => {
    try {
      const res = await api.listCentres();
      setCentres(res.data || []);
    } catch {
      setCentres([]);
    }
  }, []);

  const loadReview = useCallback(async () => {
    try {
      const res = await api.listReviewScans();
      setReviewScans(res.data || []);
    } catch {
      setReviewScans([]);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadHealth(), loadCentres(), loadReview()]);
    setRefreshing(false);
  }, [loadHealth, loadCentres, loadReview]);

  useEffect(() => {
    refreshAll();
    const id = setInterval(loadHealth, 15000);
    return () => clearInterval(id);
  }, [refreshAll, loadHealth]);

  return (
    <AppShell
      activePage={page}
      onNavigate={setPage}
      health={health}
      onRefresh={refreshAll}
      refreshing={refreshing}
    >
      {page === 'overview' && (
        <OverviewPage
          centres={centres}
          reviewScans={reviewScans}
          health={health}
          onNavigate={setPage}
        />
      )}
      {page === 'candidate' && <CandidatePage centres={centres} />}
      {page === 'centres' && <CentresPage centres={centres} onReloadCentres={loadCentres} />}
      {page === 'exam' && <ExamOpsPage reviewScans={reviewScans} onReloadReview={loadReview} />}
    </AppShell>
  );
}
