import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { useAuth, AuthUser } from '../../context/AuthContext';

export function CustomerLoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState('+91');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [error, setError] = useState('');

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ message: string; devOtp?: string }>('/auth/customer/otp/request', {
        method: 'POST',
        body: JSON.stringify({ phone }),
      });
      if (res.devOtp) setDevOtpHint(res.devOtp);
      setStep('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the OTP');
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiFetch<{ user: AuthUser }>('/auth/customer/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone, otp }),
      });
      setUser(res.user);
      navigate('/sell');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the OTP');
    }
  };

  return (
    <div style={{ maxWidth: 420, margin: '0 auto' }}>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>Customer Login</h1>
        {error && <div className="alert-error">{error}</div>}
        {devOtpHint && (
          <div className="alert-success">Test OTP: <strong>{devOtpHint}</strong></div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestOtp} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="label">Mobile Number (+91)</label>
              <input
                className="input"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Send OTP
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: 'grid', gap: 12 }}>
            <div>
              <label className="label">Enter 6-digit code</label>
              <input
                className="input"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              Verify &amp; Login
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
