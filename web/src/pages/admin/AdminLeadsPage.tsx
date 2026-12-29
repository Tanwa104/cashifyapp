import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface AdminLead {
  id: string;
  trackingCode: string;
  brand: string;
  model: string;
  area: string;
  pincode: string;
  quotedPriceInr: number;
  finalOfferInr?: number | null;
  status: string;
  customer: { name: string; phone: string };
  assignment?: { consultant: { name: string } } | null;
}

export function AdminLeadsPage() {
  const [leads, setLeads] = useState<AdminLead[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    const query = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    apiFetch<{ leads: AdminLead[] }>(`/admin/leads${query}`)
      .then((d) => setLeads(d.leads))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load phone requests'));
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const moveToInventory = async (leadId: string, basePrice: number) => {
    setError('');
    setMessage('');
    try {
      const sellPriceInr = Math.round(basePrice * 1.18);
      await apiFetch(`/inventory/from-lead/${leadId}`, {
        method: 'POST',
        body: JSON.stringify({ sellPriceInr }),
      });
      setMessage('Added to available used phones!');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this phone to stock');
    }
  };

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ margin: 0 }}>All Phone Requests</h1>
        <select className="select" style={{ width: 220 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Statuses</option>
          {[
            'waiting_for_consultant',
            'in_consult',
            'pickup_scheduled',
            'callback_pending',
            'not_interested',
            'inspected',
            'paid',
            'in_stock',
            'sold',
          ].map((s) => (
            <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>
          ))}
        </select>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Device</th>
              <th>Customer</th>
              <th>Area</th>
              <th>Buyer</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id}>
                <td><strong>{l.trackingCode}</strong></td>
                <td>{l.brand} {l.model}</td>
                <td>{l.customer.name}<br /><small>{l.customer.phone}</small></td>
                <td>{l.area} ({l.pincode})</td>
                <td>{l.assignment?.consultant.name || '—'}</td>
                <td><span className="badge badge-teal">{l.status.replaceAll('_', ' ')}</span></td>
                <td>
                  {l.status === 'paid' && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => moveToInventory(l.id, l.finalOfferInr ?? l.quotedPriceInr)}
                    >
                      Add to Stock
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
