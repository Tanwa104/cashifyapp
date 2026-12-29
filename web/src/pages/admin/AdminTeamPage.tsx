import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: 'consultant' | 'agent';
  staffStatus: 'on_duty' | 'busy' | 'off_duty';
}

export function AdminTeamPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [error, setError] = useState('');

  const load = () => {
    apiFetch<{ staff: StaffMember[] }>('/team')
      .then((d) => setStaff(d.staff))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load team'));
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (userId: string, staffStatus: 'on_duty' | 'busy' | 'off_duty') => {
    await apiFetch(`/team/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ staffStatus }),
    });
    load();
  };

  return (
    <div className="card">
      <h1 style={{ marginTop: 0 }}>Staff and Work Status</h1>
      {error && <div className="alert-error">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Duty Status</th>
              <th>Set Status</th>
            </tr>
          </thead>
          <tbody>
            {staff.map((m) => (
              <tr key={m.id}>
                <td><strong>{m.name}</strong></td>
                <td>{m.email}</td>
                <td>{m.role}</td>
                <td><span className="badge badge-teal">{m.staffStatus}</span></td>
                <td>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="btn btn-outline" onClick={() => updateStatus(m.id, 'on_duty')}>On Duty</button>
                    <button type="button" className="btn btn-outline" onClick={() => updateStatus(m.id, 'busy')}>Busy</button>
                    <button type="button" className="btn btn-outline" onClick={() => updateStatus(m.id, 'off_duty')}>Off</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
