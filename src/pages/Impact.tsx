import { useEffect, useState } from 'react';
import { useApp, useT } from '../state/AppContext';
import { readKv } from '../lib/storage';

interface SosEvent {
  id: string;
  assistance: string;
  location: string;
  at: number;
}

export function Impact() {
  const { students, lessons, progress, accessibleStudents } = useApp();
  const t = useT();
  const [devices, setDevices] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [sosEvents, setSosEvents] = useState<SosEvent[]>([]);

  useEffect(() => {
    void readKv<any[]>('assistive-devices').then((value) => setDevices(value ?? []));
    void readKv<any[]>('repair-tickets').then((value) => setTickets(value ?? []));
    void readKv<SosEvent[]>('sos-events').then((value) => setSosEvents(value ?? []));
  }, []);

  const schools = new Set(students.map((student) => student.location?.school).filter(Boolean));
  const completedLessons = progress.filter((record) => record.completed).length;
  const disabilityCategories = new Set(students.map((student) => student.mode));
  const resolvedTickets = tickets.filter((ticket) => ticket.status === 'resolved').length;
  const sdmsReady = lessons.filter((lesson) => lesson.published).length > 0 ? 'Ready' : 'In progress';

  const print = () => {
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`<!doctype html><html><head><title>Pan-African Impact Overview</title>
      <style>body{font-family:Arial,sans-serif;margin:2cm;color:#000}h1{font-size:22pt}.metric{border:1px solid #ccc;padding:12px;margin:8px 0;border-radius:8px}</style></head><body>
      <h1>National & Pan-African Impact Overview</h1>
      <div class="metric"><strong>Schools onboarded:</strong> ${schools.size || 1}</div>
      <div class="metric"><strong>Learners supported:</strong> ${students.length}</div>
      <div class="metric"><strong>Lessons adapted:</strong> ${lessons.length}</div>
      <div class="metric"><strong>Completed lesson runs:</strong> ${completedLessons}</div>
      <div class="metric"><strong>Disability categories covered:</strong> ${disabilityCategories.size}</div>
      <div class="metric"><strong>Assistive devices tracked:</strong> ${devices.length}</div>
      <div class="metric"><strong>Repair tickets resolved:</strong> ${resolvedTickets} of ${tickets.length}</div>
      <div class="metric"><strong>SOS events logged:</strong> ${sosEvents.length}</div>
      <div class="metric"><strong>SDMS readiness:</strong> ${sdmsReady}</div>
      <p><em>Anonymized metrics for MINEDUC, African Ministries of Education and donor evaluators.</em></p>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  };

  return (
    <div className="space-y-6">
      <section className="card">
        <h1 className="text-2xl font-black">National & Pan-African Impact Overview</h1>
        <p className="hint mt-2">Anonymized metrics for ministries and donors.</p>
        <button type="button" className="btn btn-primary mt-3" onClick={print}>
          Print overview
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card"><p className="text-3xl font-black">{schools.size || 1}</p><p className="hint">Schools onboarded</p></div>
        <div className="card"><p className="text-3xl font-black">{students.length}</p><p className="hint">Learners supported</p></div>
        <div className="card"><p className="text-3xl font-black">{lessons.length}</p><p className="hint">Lessons adapted</p></div>
        <div className="card"><p className="text-3xl font-black">{completedLessons}</p><p className="hint">Completed lesson runs</p></div>
        <div className="card"><p className="text-3xl font-black">{disabilityCategories.size}</p><p className="hint">Disability categories</p></div>
        <div className="card"><p className="text-3xl font-black">{devices.length}</p><p className="hint">Devices tracked</p></div>
        <div className="card"><p className="text-3xl font-black">{resolvedTickets}/{tickets.length}</p><p className="hint">Repairs resolved</p></div>
        <div className="card"><p className="text-3xl font-black">{sosEvents.length}</p><p className="hint">SOS events</p></div>
      </section>

      <section className="card">
        <h2 className="section-title">SDMS readiness</h2>
        <p className="hint">{sdmsReady} — published lessons and encrypted profiles are available for national sync.</p>
      </section>
    </div>
  );
}