import { Link } from 'react-router-dom';

export function HomePage() {
  return (
    <div style={{ display: 'grid', gap: 28 }}>
      <section
        className="card"
        style={{
          background: 'linear-gradient(135deg, #0f766e 0%, #115e59 100%)',
          color: '#fff',
          padding: '40px 28px',
        }}
      >
        <span className="badge badge-amber" style={{ marginBottom: 12 }}>
          Vadodara, Gujarat
        </span>
        <h1 style={{ fontSize: 'clamp(28px, 4vw, 42px)', margin: '0 0 12px' }}>
          Sell Your Old Phone in Vadodara
        </h1>
        <p style={{ maxWidth: 620, opacity: 0.92, margin: '0 0 24px' }}>
          Enter your phone details. Talk to a phone buyer, choose a free pickup time, and get
          paid by UPI or cash.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/sell" className="btn" style={{ background: '#f59e0b', color: '#0f172a' }}>
            Check Phone Price
          </Link>
          <Link to="/buy" className="btn" style={{ background: 'rgba(255,255,255,0.15)', color: '#fff' }}>
            Browse Used Phones
          </Link>
        </div>
      </section>

      <section className="grid-3">
        <div className="card">
          <h3>1. Check the Price</h3>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            Choose your phone brand, storage size, and condition to see an estimated price.
          </p>
        </div>
        <div className="card">
          <h3>2. Talk to a Buyer</h3>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            A Vadodara buyer reviews your phone details and confirms a pickup time.
          </p>
        </div>
        <div className="card">
          <h3>3. Phone Check &amp; Payment</h3>
          <p style={{ color: 'var(--muted)', margin: 0 }}>
            An agent checks the phone at your door and pays you by UPI or cash.
          </p>
        </div>
      </section>
    </div>
  );
}
