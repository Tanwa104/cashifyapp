import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

interface PickupDetail {
  id: string;
  addressLine: string;
  area: string;
  pincode: string;
  slotLabel: string;
  status: string;
  lead: {
    trackingCode: string;
    brand: string;
    model: string;
    quotedPriceInr: number;
    customer: { name: string; phone: string };
  };
  inspection?: { id: string; offeredPriceInr: number } | null;
}

export function AgentPickupDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pickup, setPickup] = useState<PickupDetail | null>(null);
  const [imeiLast4, setImeiLast4] = useState('');
  const [offeredPriceInr, setOfferedPriceInr] = useState(0);
  const [screenOk, setScreenOk] = useState(true);
  const [batteryOk, setBatteryOk] = useState(true);
  const [bodyOk, setBodyOk] = useState(true);
  const [photos, setPhotos] = useState<FileList | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<'upi' | 'cash' | 'bank_transfer'>('upi');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = () => {
    apiFetch<{ pickup: PickupDetail }>(`/pickups/${id}`)
      .then((d) => {
        setPickup(d.pickup);
        setOfferedPriceInr(d.pickup.inspection?.offeredPriceInr ?? d.pickup.lead.quotedPriceInr);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load pickup'));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const formData = new FormData();
      formData.append('checklist', JSON.stringify({ screenOk, batteryOk, bodyOk }));
      formData.append('imeiLast4', imeiLast4);
      formData.append('offeredPriceInr', String(offeredPriceInr));
      formData.append('customerAgreed', 'true');
      if (photos) {
        Array.from(photos).forEach((f) => formData.append('photos', f));
      }
      await apiFetch(`/inspections/${id}`, { method: 'POST', body: formData });
      setSuccess('Phone check saved. You can now record payment.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the phone check');
    }
  };

  const handleCompletePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiFetch(`/pickups/${id}/complete`, {
        method: 'POST',
        body: JSON.stringify({
          amountInr: offeredPriceInr,
          method: payoutMethod,
          reference: reference || undefined,
        }),
      });
      navigate('/agent/pickups');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record payment');
    }
  };

  if (!pickup) return <div className="card">{error || 'Loading pickup...'}</div>;

  return (
    <div style={{ maxWidth: 700, margin: '0 auto', display: 'grid', gap: 16 }}>
      <div className="card">
        <span className="badge badge-teal">{pickup.status}</span>
        <h1 style={{ margin: '8px 0' }}>
          {pickup.lead.brand} {pickup.lead.model} ({pickup.lead.trackingCode})
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)' }}>
          {pickup.lead.customer.name} ({pickup.lead.customer.phone}) • {pickup.addressLine},{' '}
          {pickup.area} ({pickup.pincode})
        </p>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {success && <div className="alert-success">{success}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>1. Check the Phone &amp; Take Photos</h2>
        <form onSubmit={handleInspection} style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <label><input type="checkbox" checked={screenOk} onChange={(e) => setScreenOk(e.target.checked)} /> Screen works</label>
            <label><input type="checkbox" checked={batteryOk} onChange={(e) => setBatteryOk(e.target.checked)} /> Battery works</label>
            <label><input type="checkbox" checked={bodyOk} onChange={(e) => setBodyOk(e.target.checked)} /> Body is okay</label>
          </div>
          <div className="grid-2">
            <div>
              <label className="label">Last 4 digits of IMEI</label>
              <input className="input" required maxLength={4} value={imeiLast4} onChange={(e) => setImeiLast4(e.target.value)} />
            </div>
            <div>
              <label className="label">Final Price (₹)</label>
              <input type="number" className="input" required value={offeredPriceInr} onChange={(e) => setOfferedPriceInr(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="label">Device Photos (JPEG/PNG/WebP)</label>
            <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhotos(e.target.files)} />
          </div>
          <button type="submit" className="btn btn-primary">Save Phone Check</button>
        </form>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>2. Take the Phone &amp; Record Payment</h2>
        <form onSubmit={handleCompletePayout} style={{ display: 'grid', gap: 12 }}>
          <div className="grid-2">
            <div>
              <label className="label">Payment Method</label>
              <select className="select" value={payoutMethod} onChange={(e) => setPayoutMethod(e.target.value as 'upi' | 'cash' | 'bank_transfer')}>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>
            <div>
              <label className="label">UPI or Receipt Number</label>
              <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Optional UTR / Cash receipt" />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={!pickup.inspection}>
            Complete Collection &amp; Payout (₹{offeredPriceInr.toLocaleString('en-IN')})
          </button>
        </form>
      </div>
    </div>
  );
}
