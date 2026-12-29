import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

interface AgentPickup {
  id: string;
  scheduledAt: string;
  slotLabel: string;
  area: string;
  pincode: string;
  status: string;
  lead: {
    trackingCode: string;
    brand: string;
    model: string;
    quotedPriceInr: number;
    customer: { name: string; phone: string };
  };
}

export function AgentPickupsPage() {
  const [pickups, setPickups] = useState<AgentPickup[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ pickups: AgentPickup[] }>('/pickups/my')
      .then((d) => setPickups(d.pickups))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load pickups'));
  }, []);

  return (
    <div className="card">
      <h1 style={{ marginTop: 0 }}>My Pickups</h1>
      {error && <div className="alert-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Tracking</th>
              <th>Device</th>
              <th>Customer</th>
              <th>Location</th>
              <th>Slot</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pickups.map((p) => (
              <tr key={p.id}>
                <td><strong>{p.lead.trackingCode}</strong></td>
                <td>{p.lead.brand} {p.lead.model}</td>
                <td>{p.lead.customer.name}<br /><small>{p.lead.customer.phone}</small></td>
                <td>{p.area} ({p.pincode})</td>
                <td>{p.slotLabel}</td>
                <td><span className="badge badge-teal">{p.status}</span></td>
                <td>
                  <Link to={`/agent/pickups/${p.id}`} className="btn btn-primary">
                    Check Phone
                  </Link>
                </td>
              </tr>
            ))}
            {pickups.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  No pickups assigned yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
