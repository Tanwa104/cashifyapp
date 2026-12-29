import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { connectSocket } from '../../lib/socket';
import { useAuth } from '../../context/AuthContext';

interface QueueLead {
  id: string;
  trackingCode: string;
  brand: string;
  model: string;
  storageGb: number;
  quotedPriceInr: number;
  area: string;
  pincode: string;
  status: string;
  customer: { name: string; phone: string };
  assignment?: { consultantId: string; acceptedAt?: string | null; consultant: { name: string } } | null;
}

export function ConsultantQueuePage() {
  const { user, refreshUser } = useAuth();
  const [leads, setLeads] = useState<QueueLead[]>([]);
  const [error, setError] = useState('');
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const loadQueue = async () => {
    try {
      const res = await apiFetch<{ leads: QueueLead[] }>('/consult-queue');
      setLeads(res.leads);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the list');
    }
  };

  useEffect(() => {
    loadQueue();
    const socket = connectSocket();
    const reload = () => loadQueue();
    socket.on('lead:new', reload);
    socket.on('lead:assigned', reload);
    socket.on('lead:updated', reload);
    return () => {
      socket.off('lead:new', reload);
      socket.off('lead:assigned', reload);
      socket.off('lead:updated', reload);
    };
  }, []);

  const handleClaim = async (leadId: string) => {
    setError('');
    setClaimingId(leadId);
    try {
      await apiFetch(`/consult-queue/${leadId}/claim`, { method: 'POST', body: JSON.stringify({}) });
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not take this request');
    } finally {
      setClaimingId(null);
    }
  };

  const toggleDuty = async (staffStatus: 'on_duty' | 'busy' | 'off_duty') => {
    await apiFetch('/team/me/status', {
      method: 'PATCH',
      body: JSON.stringify({ staffStatus }),
    });
    await refreshUser();
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>Phone Sale Requests</h1>
          <div style={{ color: 'var(--muted)', fontSize: 13 }}>
            New Vadodara requests • Status:{' '}
            <strong>{user?.staffStatus ? user.staffStatus.replaceAll('_', ' ') : 'not set'}</strong>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-outline" onClick={() => toggleDuty('on_duty')}>
            On Duty
          </button>
          <button type="button" className="btn btn-outline" onClick={() => toggleDuty('busy')}>
            Busy
          </button>
          <button type="button" className="btn btn-outline" onClick={() => toggleDuty('off_duty')}>
            Off Duty
          </button>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="card table-wrap">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Device</th>
              <th>Customer</th>
              <th>Vadodara Area</th>
              <th>Quote</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((lead) => (
              <tr key={lead.id}>
                <td><strong>{lead.trackingCode}</strong></td>
                <td>{lead.brand} {lead.model} ({lead.storageGb}GB)</td>
                <td>{lead.customer.name}<br /><small>{lead.customer.phone}</small></td>
                <td>{lead.area} ({lead.pincode})</td>
                <td>₹{lead.quotedPriceInr.toLocaleString('en-IN')}</td>
                <td><span className="badge badge-teal">{lead.status.replaceAll('_', ' ')}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {(!lead.assignment || !lead.assignment.acceptedAt) && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={claimingId === lead.id}
                        onClick={() => handleClaim(lead.id)}
                      >
                        {claimingId === lead.id ? 'Taking...' : 'Take Request'}
                      </button>
                    )}
                    <Link to={`/consultant/leads/${lead.id}`} className="btn btn-outline">
                      Open
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {leads.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  No phone sale requests waiting now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
