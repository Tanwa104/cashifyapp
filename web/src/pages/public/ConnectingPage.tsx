import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { connectSocket } from '../../lib/socket';

interface LeadSummary {
  id: string;
  trackingCode: string;
  brand: string;
  model: string;
  quotedPriceInr: number;
  status: string;
}

export function ConnectingPage() {
  const { leadId } = useParams();
  const location = useLocation();
  const initialLead = (location.state as { lead?: LeadSummary } | null)?.lead;
  const [status, setStatus] = useState(initialLead?.status || 'waiting_for_consultant');

  useEffect(() => {
    const socket = connectSocket();
    const handler = (payload: { leadId: string; status: string }) => {
      if (payload.leadId === leadId) {
        setStatus(payload.status);
      }
    };
    socket.on('lead:updated', handler);
    return () => {
      socket.off('lead:updated', handler);
    };
  }, [leadId]);

  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="card" style={{ textAlign: 'center', padding: 32 }}>
        <span className="badge badge-teal" style={{ marginBottom: 12 }}>
          Status: {status.replaceAll('_', ' ')}
        </span>
        <h1 style={{ marginTop: 0 }}>
          {status === 'callback_pending'
            ? 'All Buyers Are Busy — We Will Call You'
            : status === 'in_consult'
              ? 'Buyer Connected!'
              : 'Connecting You to a Vadodara Buyer...'}
        </h1>

        {initialLead && (
          <div
            style={{
              background: '#f1f5f9',
              borderRadius: 10,
              padding: 16,
              margin: '16px 0',
            }}
          >
            <div style={{ fontSize: 13, color: 'var(--muted)' }}>Estimated Price</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: 'var(--primary)' }}>
              ₹{initialLead.quotedPriceInr.toLocaleString('en-IN')}
            </div>
            <div style={{ fontSize: 14, marginTop: 6 }}>
              {initialLead.brand} {initialLead.model} • Tracking:{' '}
              <strong>{initialLead.trackingCode}</strong>
            </div>
          </div>
        )}

        <p style={{ color: 'var(--muted)' }}>
          Keep your phone nearby. A Vadodara buyer will call you to confirm the pickup time.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 20 }}>
          <Link to="/track" className="btn btn-primary">
            Track Request
          </Link>
          <Link to="/" className="btn btn-outline">
            Back Home
          </Link>
        </div>
      </div>
    </div>
  );
}
