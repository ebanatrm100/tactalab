import { useEffect, useState } from 'react';
import { useApp, useT } from '../state/AppContext';
import { readKv, writeKv } from '../lib/storage';

interface AssistiveDevice {
  id: string;
  name: string;
  type: string;
  serial: string;
  school: string;
  owner: string;
  status: 'working' | 'needs-repair' | 'in-repair';
  createdAt: number;
}

interface RepairTicket {
  id: string;
  deviceId: string;
  issue: string;
  assistance: string;
  status: 'open' | 'in-progress' | 'resolved';
  createdAt: number;
  resolvedAt?: number;
}

interface Technician {
  id: string;
  name: string;
  service: string;
  district: string;
  phone: string;
  country: string;
}

const RWANDAN_TECHNICIANS: Technician[] = [
  { id: 't-1', name: 'NCPD Assistive Tech Desk', service: 'Braille & screen reader support', district: 'Kigali', phone: '+250 788 000 900', country: 'Rwanda' },
  { id: 't-2', name: 'Rwanda Union of the Blind', service: 'Perkins Brailler repair', district: 'Kigali', phone: '+250 788 000 901', country: 'Rwanda' },
  { id: 't-3', name: 'Masaka Rehabilitation Centre', service: 'Wheelchair & mobility devices', district: 'Kicukiro', phone: '+250 788 000 902', country: 'Rwanda' },
  { id: 't-4', name: 'RBC Hearing & Speech Clinic', service: 'Hearing aids', district: 'Gasabo', phone: '+250 788 000 903', country: 'Rwanda' },
  { id: 't-5', name: 'District Education Office ICT', service: 'Screen-reader laptops', district: 'Nyabihu', phone: '+250 788 000 904', country: 'Rwanda' },
];

export function Devices() {
  const { notify, a11y } = useApp();
  const t = useT();
  const [devices, setDevices] = useState<AssistiveDevice[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [technicians, setTechnicians] = useState<Technician[]>(RWANDAN_TECHNICIANS);
  const [deviceForm, setDeviceForm] = useState({ name: '', type: 'Perkins Brailler', serial: '', school: '', owner: '' });
  const [ticketForm, setTicketForm] = useState({ deviceId: '', issue: '', assistance: 'Need device repair' });

  useEffect(() => {
    void readKv<AssistiveDevice[]>('assistive-devices').then((value) => {
      if (value) setDevices(value);
    });
    void readKv<RepairTicket[]>('repair-tickets').then((value) => {
      if (value) setTickets(value);
    });
    void readKv<Technician[]>('technician-directory').then((value) => {
      if (value) setTechnicians(value);
    });
  }, []);

  useEffect(() => {
    void writeKv('assistive-devices', devices);
  }, [devices]);
  useEffect(() => {
    void writeKv('repair-tickets', tickets);
  }, [tickets]);
  useEffect(() => {
    void writeKv('technician-directory', technicians);
  }, [technicians]);

  const addDevice = () => {
    if (!deviceForm.name.trim()) return;
    setDevices((current) => [
      ...current,
      {
        id: `device-${Date.now()}`,
        name: deviceForm.name.trim(),
        type: deviceForm.type,
        serial: deviceForm.serial.trim(),
        school: deviceForm.school.trim() || 'Mukamira Secondary School',
        owner: deviceForm.owner.trim() || 'Student',
        status: 'working',
        createdAt: Date.now(),
      },
    ]);
    setDeviceForm({ name: '', type: 'Perkins Brailler', serial: '', school: '', owner: '' });
    notify('Device added to inventory.', 'success');
  };

  const submitTicket = () => {
    if (!ticketForm.deviceId || !ticketForm.issue.trim()) return;
    setTickets((current) => [
      {
        id: `ticket-${Date.now()}`,
        deviceId: ticketForm.deviceId,
        issue: ticketForm.issue.trim(),
        assistance: ticketForm.assistance,
        status: 'open',
        createdAt: Date.now(),
      },
      ...current,
    ]);
    setDevices((current) =>
      current.map((device) =>
        device.id === ticketForm.deviceId ? { ...device, status: 'needs-repair' } : device,
      ),
    );
    setTicketForm({ deviceId: '', issue: '', assistance: 'Need device repair' });
    notify('Repair ticket submitted.', 'success');
  };

  const resolveTicket = (id: string) => {
    setTickets((current) =>
      current.map((ticket) =>
        ticket.id === id ? { ...ticket, status: 'resolved', resolvedAt: Date.now() } : ticket,
      ),
    );
    notify('Ticket marked resolved.', 'success');
  };

  const averageTurnaround = () => {
    const resolved = tickets.filter((ticket) => ticket.resolvedAt);
    if (resolved.length === 0) return '—';
    const average = resolved.reduce((sum, ticket) => sum + (ticket.resolvedAt! - ticket.createdAt), 0) / resolved.length;
    return `${Math.round(average / (24 * 60 * 60 * 1000))} days`;
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <h1 className="text-2xl font-black">Assistive Device Inventory & Repair Hub</h1>
        <p className="hint mt-2">Log devices, submit repair tickets and track turnaround time.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Register device</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" placeholder="Device name" value={deviceForm.name} onChange={(event) => setDeviceForm({ ...deviceForm, name: event.target.value })} />
          <select className="select" value={deviceForm.type} onChange={(event) => setDeviceForm({ ...deviceForm, type: event.target.value })}>
            <option>Perkins Brailler</option>
            <option>Orbit Reader</option>
            <option>Hearing aid</option>
            <option>Wheelchair</option>
            <option>Screen-reader laptop</option>
          </select>
          <input className="input" placeholder="Serial number" value={deviceForm.serial} onChange={(event) => setDeviceForm({ ...deviceForm, serial: event.target.value })} />
          <input className="input" placeholder="School" value={deviceForm.school} onChange={(event) => setDeviceForm({ ...deviceForm, school: event.target.value })} />
          <input className="input" placeholder="Owner / student" value={deviceForm.owner} onChange={(event) => setDeviceForm({ ...deviceForm, owner: event.target.value })} />
        </div>
        <button type="button" className="btn btn-primary" onClick={addDevice}>
          Add device
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Inventory ({devices.length})</h2>
        <div className="space-y-2">
          {devices.map((device) => (
            <div key={device.id} className="surface-muted p-3">
              <p className="font-bold">{device.name}</p>
              <p className="hint">{device.type} · {device.serial || 'no serial'} · {device.school} · {device.owner}</p>
              <span className="badge">{device.status}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Submit repair ticket</h2>
        <select className="select" value={ticketForm.deviceId} onChange={(event) => setTicketForm({ ...ticketForm, deviceId: event.target.value })}>
          <option value="">Select device</option>
          {devices.map((device) => (
            <option key={device.id} value={device.id}>
              {device.name}
            </option>
          ))}
        </select>
        <textarea className="textarea !min-h-[5rem]" placeholder="What broke?" value={ticketForm.issue} onChange={(event) => setTicketForm({ ...ticketForm, issue: event.target.value })} />
        <select className="select" value={ticketForm.assistance} onChange={(event) => setTicketForm({ ...ticketForm, assistance: event.target.value })}>
          <option>Need device repair</option>
          <option>Need replacement device</option>
          <option>Need accessibility support</option>
        </select>
        <button type="button" className="btn btn-primary" onClick={submitTicket}>
          Submit ticket
        </button>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Repair tickets</h2>
        <p className="hint">Average turnaround: {averageTurnaround()}</p>
        <div className="space-y-2">
          {tickets.map((ticket) => {
            const device = devices.find((item) => item.id === ticket.deviceId);
            return (
              <div key={ticket.id} className="surface-muted p-3">
                <p className="font-bold">{device?.name ?? ticket.deviceId}</p>
                <p className="hint">{ticket.issue}</p>
                <p className="hint">Status: {ticket.status} · opened {new Date(ticket.createdAt).toLocaleDateString()}</p>
                {ticket.status !== 'resolved' ? (
                  <button type="button" className="btn btn-secondary mt-2" onClick={() => resolveTicket(ticket.id)}>
                    Mark resolved
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="section-title">Local technician & district resource directory</h2>
        <div className="space-y-2">
          {technicians.map((tech) => (
            <div key={tech.id} className="surface-muted p-3">
              <p className="font-bold">{tech.name}</p>
              <p className="hint">{tech.service} · {tech.district}, {tech.country} · {tech.phone}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}