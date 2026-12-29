import { Link, useParams } from 'react-router-dom';

export function PickupConfirmedPage() {
  const { trackingCode } = useParams();

  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="card" style={{ textAlign: 'center', padding: 32 }}>
        <span className="badge badge-teal">Pickup Confirmed</span>
        <h1>Pickup Time Confirmed</h1>
        <p style={{ color: 'var(--muted)' }}>
          Tracking Code: <strong>{trackingCode}</strong>. A Vadodara pickup agent will check
          your phone at your address and pay you by UPI or cash.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12, marginTop: 20 }}>
          <Link to="/track" className="btn btn-primary">
            Track Live Status
          </Link>
          <Link to="/" className="btn btn-outline">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
