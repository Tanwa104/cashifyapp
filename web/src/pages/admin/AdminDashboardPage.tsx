import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

interface DashboardStats {
  totalLeads: number;
  leadsByStatus: Array<{ status: string; count: number }>;
  inventoryByStatus: Array<{ status: string; count: number }>;
  payouts: { count: number; totalAmountInr: number };
}

export function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<DashboardStats>('/admin/dashboard')
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'));
  }, []);

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ margin: 0 }}>Admin Home</h1>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/admin/leads" className="btn btn-outline">Phone Requests</Link>
          <Link to="/admin/team" className="btn btn-outline">Team</Link>
          <Link to="/admin/inventory" className="btn btn-outline">Used Phone Stock</Link>
          <Link to="/admin/settings" className="btn btn-outline">Settings</Link>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {stats && (
        <>
          <div className="grid-3">
            <div className="card">
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>All Phone Sale Requests</div>
              <div style={{ fontSize: 30, fontWeight: 800 }}>{stats.totalLeads}</div>
            </div>
            <div className="card">
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>Payments Made</div>
              <div style={{ fontSize: 30, fontWeight: 800 }}>{stats.payouts.count}</div>
            </div>
            <div className="card">
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>Total Money Paid</div>
              <div style={{ fontSize: 30, fontWeight: 800, color: 'var(--primary)' }}>
                ₹{stats.payouts.totalAmountInr.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Requests by Status</h3>
              {stats.leadsByStatus.map((g) => (
                <div key={g.status} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span>{g.status.replaceAll('_', ' ')}</span>
                  <strong>{g.count}</strong>
                </div>
              ))}
            </div>
            <div className="card">
              <h3 style={{ marginTop: 0 }}>Used Phone Summary</h3>
              {stats.inventoryByStatus.map((g) => (
                <div key={g.status} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <span>{g.status.replaceAll('_', ' ')}</span>
                  <strong>{g.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
