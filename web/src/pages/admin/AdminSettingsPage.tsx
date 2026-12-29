import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface Zone {
  pincode: string;
  areas: string[];
}

export function AdminSettingsPage() {
  const [zones, setZones] = useState<Zone[]>([]);

  useEffect(() => {
    apiFetch<{ pincodes: Zone[] }>('/admin/settings/vadodara-pincodes')
      .then((d) => setZones(d.pincodes))
      .catch(() => {});
  }, []);

  return (
    <div className="card">
      <h1 style={{ marginTop: 0 }}>Vadodara Postal Codes</h1>
      <p style={{ color: 'var(--muted)' }}>
        Phone pickup and sale requests are available only for these Vadodara postal codes.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Postal Code</th>
              <th>Areas</th>
            </tr>
          </thead>
          <tbody>
            {zones.map((z) => (
              <tr key={z.pincode}>
                <td><strong>{z.pincode}</strong></td>
                <td>{z.areas.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
