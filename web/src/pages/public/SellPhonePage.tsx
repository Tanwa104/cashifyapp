import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api';

interface VadodaraZone {
  pincode: string;
  areas: string[];
}

const ISSUES_LIST = [
  { id: 'minor_scratches', label: 'Small scratches on the body' },
  { id: 'screen_crack', label: 'Cracked or damaged screen' },
  { id: 'battery_weak', label: 'Battery health below 80%' },
  { id: 'camera_issue', label: 'Camera or focus problem' },
  { id: 'no_box', label: 'Phone box missing' },
];

export function SellPhonePage() {
  const navigate = useNavigate();
  const [zones, setZones] = useState<VadodaraZone[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('+91');
  const [brand, setBrand] = useState('Apple');
  const [model, setModel] = useState('');
  const [storageGb, setStorageGb] = useState(128);
  const [conditionGrade, setConditionGrade] = useState<'like_new' | 'good' | 'fair' | 'damaged'>('good');
  const [issues, setIssues] = useState<string[]>([]);
  const [pincode, setPincode] = useState('390007');
  const [area, setArea] = useState('Alkapuri');
  const [addressLine, setAddressLine] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ pincodes: VadodaraZone[] }>('/vadodara-pincodes')
      .then((d) => setZones(d.pincodes))
      .catch(() => {});
  }, []);

  const currentAreas = zones.find((z) => z.pincode === pincode)?.areas ?? [];

  const handlePincodeChange = (nextPin: string) => {
    setPincode(nextPin);
    const areas = zones.find((z) => z.pincode === nextPin)?.areas ?? [];
    if (areas.length > 0) setArea(areas[0]);
  };

  const toggleIssue = (id: string) => {
    setIssues((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        lead: { id: string; trackingCode: string; quotedPriceInr: number; status: string };
        routingMode: string;
      }>('/leads', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          phone,
          brand,
          model,
          storageGb: Number(storageGb),
          conditionGrade,
          issues,
          pincode,
          area,
          addressLine: addressLine || undefined,
        }),
      });
      navigate(`/connecting/${res.lead.id}`, { state: { lead: res.lead } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the phone details');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <div className="card">
        <h1 style={{ marginTop: 0 }}>Sell Your Phone in Vadodara</h1>
        <p style={{ color: 'var(--muted)', marginTop: 0 }}>
          Available only in Vadodara. See a phone price and connect with a buyer.
        </p>

        {error && <div className="alert-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
          <div className="grid-2">
            <div>
              <label className="label">Your Name</label>
              <input
                className="input"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Karan Mehta"
              />
            </div>
            <div>
              <label className="label">Mobile Number (+91...)</label>
              <input
                className="input"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
              />
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label className="label">Brand</label>
              <select className="select" value={brand} onChange={(e) => setBrand(e.target.value)}>
                {['Apple', 'Samsung', 'OnePlus', 'Google', 'Xiaomi', 'Vivo', 'Oppo', 'Realme'].map(
                  (b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="label">Model</label>
              <input
                className="input"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. iPhone 14"
              />
            </div>
            <div>
              <label className="label">Storage Size (GB)</label>
              <select
                className="select"
                value={storageGb}
                onChange={(e) => setStorageGb(Number(e.target.value))}
              >
                {[64, 128, 256, 512, 1024].map((s) => (
                  <option key={s} value={s}>
                    {s} GB
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Overall Condition</label>
            <select
              className="select"
              value={conditionGrade}
              onChange={(e) =>
                setConditionGrade(e.target.value as 'like_new' | 'good' | 'fair' | 'damaged')
              }
            >
              <option value="like_new">Like New</option>
              <option value="good">Good - used lightly</option>
              <option value="fair">Fair - visible marks</option>
              <option value="damaged">Damaged or cracked</option>
            </select>
          </div>

          <div>
            <label className="label">Known Issues (if any)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {ISSUES_LIST.map((item) => (
                <label
                  key={item.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    padding: '6px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={issues.includes(item.id)}
                    onChange={() => toggleIssue(item.id)}
                  />
                  {item.label}
                </label>
              ))}
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="label">Vadodara Postal Code</label>
              <select
                className="select"
                value={pincode}
                onChange={(e) => handlePincodeChange(e.target.value)}
              >
                {zones.length > 0 ? (
                  zones.map((z) => (
                    <option key={z.pincode} value={z.pincode}>
                      {z.pincode} ({z.areas[0]})
                    </option>
                  ))
                ) : (
                  <option value="390007">390007 (Alkapuri)</option>
                )}
              </select>
            </div>
            <div>
              <label className="label">Area</label>
              <select className="select" value={area} onChange={(e) => setArea(e.target.value)}>
                {(currentAreas.length > 0 ? currentAreas : [area]).map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Pickup Address (can add later)</label>
            <input
              className="input"
              value={addressLine}
              onChange={(e) => setAddressLine(e.target.value)}
              placeholder="House/Flat no, Society, Landmark in Vadodara"
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Connecting...' : 'Check Price & Connect with Buyer'}
          </button>
        </form>
      </div>
    </div>
  );
}
