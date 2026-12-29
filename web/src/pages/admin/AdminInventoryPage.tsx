import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface InventoryRow {
  id: string;
  sku: string;
  brand: string;
  model: string;
  storageGb: number;
  buyPriceInr: number;
  sellPriceInr: number;
  status: string;
}

export function AdminInventoryPage() {
  const [items, setItems] = useState<InventoryRow[]>([]);
  const [error, setError] = useState('');

  const load = () => {
    apiFetch<{ items: InventoryRow[] }>('/inventory')
      .then((d) => setItems(d.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load used phones'));
  };

  useEffect(() => {
    load();
  }, []);

  const markSold = async (id: string) => {
    const buyerName = window.prompt('Buyer Name:');
    const buyerPhone = window.prompt('Buyer Phone (+91XXXXXXXXXX):');
    if (!buyerName || !buyerPhone) return;
    try {
      await apiFetch(`/inventory/${id}/sold`, {
        method: 'PATCH',
        body: JSON.stringify({ buyerName, buyerPhone }),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark as sold');
    }
  };

  return (
    <div className="card">
      <h1 style={{ marginTop: 0 }}>Used Phone Stock</h1>
      {error && <div className="alert-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Stock Code</th>
              <th>Device</th>
              <th>Buy Price</th>
              <th>Sell Price</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td><strong>{item.sku}</strong></td>
                <td>{item.brand} {item.model} ({item.storageGb}GB)</td>
                <td>₹{item.buyPriceInr.toLocaleString('en-IN')}</td>
                <td>₹{item.sellPriceInr.toLocaleString('en-IN')}</td>
                <td><span className="badge badge-teal">{item.status}</span></td>
                <td>
                  {item.status === 'in_stock' && (
                    <button type="button" className="btn btn-primary" onClick={() => markSold(item.id)}>
                      Mark Sold
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
