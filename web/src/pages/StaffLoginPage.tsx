import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { AuthUser, UserRole, useAuth } from '../context/AuthContext';

export function StaffLoginPage({
  title,
  expectedRole,
  redirectTo,
}: {
  title: string;
  expectedRole: UserRole;
  redirectTo: string;
}) {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/staff/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (res.user.role !== expectedRole && res.user.role !== 'admin') {
        setError(`This account is for ${res.user.role}, not ${expectedRole}.`);
        return;
      }
      setUser(res.user);
      navigate(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log in');
    }
  };

  return (
    <div style={{ maxWidth: 420, margin: '0 auto' }}>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>{title}</h1>
        {error && <div className="alert-error">{error}</div>}
        <form onSubmit={handleLogin} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              className="input"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              className="input"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Sign In
          </button>
        </form>
      </div>
    </div>
  );
}
