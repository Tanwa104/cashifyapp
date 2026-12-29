import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

interface LeadDetail {
  id: string;
  trackingCode: string;
  brand: string;
  model: string;
  storageGb: number;
  conditionGrade: string;
  quotedPriceInr: number;
  pincode: string;
  area: string;
  addressLine?: string | null;
  status: string;
  customer: { name: string; phone: string };
}

export function ConsultantLeadDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [addressLine, setAddressLine] = useState('');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [slotLabel, setSlotLabel] = useState('10:00 AM - 12:00 PM');
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10),
  );
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch<{ lead: LeadDetail }>(`/leads/${id}`)
      .then((d) => {
        setLead(d.lead);
        setAddressLine(d.lead.addressLine || '');
        setArea(d.lead.area);
        setPincode(d.lead.pincode);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load this request'));
  }, [id]);

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/consult-queue/${id}/schedule-pickup`, {
        method: 'POST',
        body: JSON.stringify({
          scheduledAt: new Date(`${scheduledDate}T10:00:00`).toISOString(),
          slotLabel,
          addressLine,
          area,
          pincode,
        }),
      });
      setMessage('Pickup scheduled successfully!');
      setTimeout(() => navigate('/consultant/queue'), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set the pickup');
    }
  };

  const markStatus = async (action: 'not-interested' | 'callback') => {
    setError('');
    try {
      await apiFetch(`/consult-queue/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      navigate('/consultant/queue');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update this request');
    }
  };

  if (!lead) return <div className="card">{error || 'Loading request...'}</div>;

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', display: 'grid', gap: 16 }}>
      <div className="card">
        <span className="badge badge-teal">{lead.status.replaceAll('_', ' ')}</span>
        <h1 style={{ margin: '8px 0' }}>
          {lead.brand} {lead.model} ({lead.storageGb} GB) — {lead.trackingCode}
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)' }}>
          Customer: <strong>{lead.customer.name}</strong> ({lead.customer.phone}) • First price: ₹
          {lead.quotedPriceInr.toLocaleString('en-IN')}
        </p>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {message && <div className="alert-success">{message}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Set the Pickup Time</h2>
        <form onSubmit={handleSchedule} style={{ display: 'grid', gap: 12 }}>
          <div className="grid-2">
            <div>
              <label className="label">Pickup Date</label>
              <input
                type="date"
                className="input"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Time Slot</label>
              <select
                className="select"
                value={slotLabel}
                onChange={(e) => setSlotLabel(e.target.value)}
              >
                <option>10:00 AM - 12:00 PM</option>
                <option>12:00 PM - 03:00 PM</option>
                <option>03:00 PM - 06:00 PM</option>
                <option>06:00 PM - 08:00 PM</option>
              </select>
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="label">Vadodara Postal Code</label>
              <input
                className="input"
                required
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
            </div>
            <div>
              <label className="label">Area</label>
              <input
                className="input"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="label">Full Pickup Address</label>
            <input
              className="input"
              required
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="House/Flat No, Society, Landmark"
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary">
              Schedule Pickup
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => markStatus('callback')}
            >
              Mark Callback
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => markStatus('not-interested')}
            >
              Not Interested
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
