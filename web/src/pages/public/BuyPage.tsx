import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface PublicInventoryItem {
  id: string;
  sku: string;
  brand: string;
  model: string;
  storageGb: number;
  conditionGrade: string;
  sellPriceInr: number;
}

export function BuyPage() {
  const [items, setItems] = useState<PublicInventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: PublicInventoryItem[] }>('/inventory/public')
      .then((d) => setItems(d.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Buy Checked Used Phones in Vadodara</h1>
      <p style={{ color: 'var(--muted)' }}>
        Every phone is checked before sale. You can replace it within 7 days if needed.
      </p>

      {loading ? (
        <div className="card">Loading phones...</div>
      ) : items.length === 0 ? (
        <div className="card">No phones are available now. Please check again soon.</div>
      ) : (
        <div className="grid-3">
          {items.map((item) => (
            <div key={item.id} className="card">
              <span className="badge badge-teal">{item.conditionGrade.replaceAll('_', ' ')}</span>
              <h3 style={{ margin: '10px 0 4px' }}>
                {item.brand} {item.model}
              </h3>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{item.storageGb} GB • Stock code {item.sku}</div>
              <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--primary)', marginTop: 12 }}>
                ₹{item.sellPriceInr.toLocaleString('en-IN')}
              </div>
              <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 0 }}>
                Call +91-265-555-0100 or visit the Alkapuri store to reserve.
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
