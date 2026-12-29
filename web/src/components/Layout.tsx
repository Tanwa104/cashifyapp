import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header
        style={{
          background: '#fff',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          zIndex: 20,
        }}
      >
        <div
          className="container"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 64,
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Link to="/" style={{ fontWeight: 800, fontSize: 18, color: 'var(--primary)' }}>
            VadodaraPhone
          </Link>

          <nav style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', fontSize: 14 }}>
            <Link to="/sell">Sell Phone</Link>
            <Link to="/buy">Buy Used Phones</Link>
            <Link to="/track">Track</Link>
            <Link to="/about">About</Link>
            <Link to="/contact">Contact</Link>

            {user?.role === 'consultant' && <Link to="/consultant/queue">Queue</Link>}
            {user?.role === 'agent' && <Link to="/agent/pickups">My Pickups</Link>}
            {user?.role === 'admin' && <Link to="/admin/dashboard">Admin</Link>}

            {user ? (
              <button type="button" className="btn btn-outline" onClick={handleLogout}>
                Logout ({user.name.split(' ')[0]})
              </button>
            ) : (
              <Link to="/login" className="btn btn-primary">
                Login
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="container" style={{ flex: 1, padding: '24px 16px' }}>
        {children}
      </main>

      <footer
        style={{
          borderTop: '1px solid var(--border)',
          background: '#fff',
          padding: '20px 16px',
          fontSize: 13,
          color: 'var(--muted)',
        }}
      >
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <span>VadodaraPhone — For Vadodara, Gujarat (390001–390025)</span>
          <span style={{ display: 'flex', gap: 14 }}>
            <Link to="/consultant/login">Buyer Login</Link>
            <Link to="/agent/login">Pickup Staff Login</Link>
            <Link to="/admin/login">Admin Portal</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
