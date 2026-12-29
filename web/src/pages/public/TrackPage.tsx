import React, { useState } from 'react';
import { apiFetch } from '../../lib/api';

interface TrackedLead {
  trackingCode: string;
  brand: string;
  model: string;
  storageGb: number;
  quotedPriceInr: number;
  finalOfferInr?: number | null;
  area: string;
  pincode: string;
  status: string;
  pickup?: { scheduledAt: string; slotLabel: string; status: string } | null;
}

export function TrackPage() {
  const [trackingCode, setTrackingCode] = useState('');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [lead, setLead] = useState<TrackedLead | null>(null);
  const [error, setError] = useState('');

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLead(null);
    try {
      const res = await apiFetch<{ lead: TrackedLead }>(
        `/leads/track/${encodeURIComponent(trackingCode.trim())}?phoneLast4=${encodeURIComponent(phoneLast4.trim())}`,
      );
      setLead(res.lead);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find this request');
    }
  };

  return (
    <div style={{ maxWidth: 560, margin: '0 auto' }}>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>Track Your Phone Sale</h1>
        {error && <div className="alert-error">{error}</div>}
        <form onSubmit={handleTrack} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label className="label">Tracking Code</label>
            <input
              className="input"
              required
              value={trackingCode}
              onChange={(e) => setTrackingCode(e.target.value)}
              placeholder="e.g. BRD-1001"
            />
          </div>
          <div>
            <label className="label">Last 4 Digits of Phone</label>
            <input
              className="input"
              required
              maxLength={4}
              value={phoneLast4}
              onChange={(e) => setPhoneLast4(e.target.value)}
              placeholder="e.g. 3210"
            />
          </div>
          <button type="submit" className="btn btn-primary">
            Check Status
          </button>
        </form>

        {lead && (
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>
                {lead.brand} {lead.model} ({lead.storageGb} GB)
              </strong>
              <span className="badge badge-teal">{lead.status.replaceAll('_', ' ')}</span>
            </div>
            <p style={{ margin: '8px 0', color: 'var(--muted)' }}>
              Area: {lead.area}, {lead.pincode} • First price: ₹{lead.quotedPriceInr.toLocaleString('en-IN')}
              {lead.finalOfferInr ? ` • Final price: ₹${lead.finalOfferInr.toLocaleString('en-IN')}` : ''}
            </p>
            {lead.pickup && (
              <p style={{ margin: 0, fontSize: 13 }}>
                Pickup Slot: <strong>{lead.pickup.slotLabel}</strong> (
                {new Date(lead.pickup.scheduledAt).toLocaleDateString()})
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
