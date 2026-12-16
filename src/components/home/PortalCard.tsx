import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface Portal {
  key: string;
  title: string;
  description: string;
  action: string;
  href: string;
  icon: ReactNode;
  iconBg: string;
  iconInk: string;
  accent: string;
  hoverBorder: string;
  fullWidth?: boolean;
}

interface PortalCardProps {
  portal: Portal;
}

export function PortalCard({ portal }: PortalCardProps) {
  return (
    <Link
      to={portal.href}
      className={`portal-card group flex h-full flex-col gap-3 rounded-2xl border bg-[#FFFFFF] p-6 shadow-[0_1px_0_rgba(20,46,64,0.04)] transition duration-150 ease-out hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-18px_rgba(20,46,64,0.35)] ${
        portal.fullWidth ? 'md:col-span-2' : ''
      }`}
      style={{ borderColor: '#D9E3E6', borderTop: `4px solid ${portal.accent}` }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = portal.hoverBorder;
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = '#D9E3E6';
      }}
      aria-label={`${portal.action}: ${portal.title}`}
    >
      <span
        aria-hidden="true"
        className="grid h-12 w-12 place-items-center rounded-xl text-2xl"
        style={{ background: portal.iconBg, color: portal.iconInk }}
      >
        {portal.icon}
      </span>
      <span className="text-lg font-black text-[#203746]">{portal.title}</span>
      <span className="text-sm text-[#536773]">{portal.description}</span>
      <span
        className="mt-auto inline-flex items-center gap-2 font-bold"
        style={{ color: portal.iconInk }}
      >
        {portal.action}
        <span
          aria-hidden="true"
          className="transition-transform duration-150 group-hover:translate-x-1"
        >
          →
        </span>
      </span>
    </Link>
  );
}