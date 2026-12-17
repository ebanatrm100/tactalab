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
      className={`portal-card group flex h-full min-h-[44px] flex-col gap-3 rounded-2xl border border-[#C8D8DA] bg-[#FFFFFF] p-6 shadow-[0_10px_28px_-10px_rgba(20,46,64,0.12)] transition duration-150 ease-out hover:-translate-y-1 hover:shadow-xl focus-visible:outline focus-visible:outline-3 focus-visible:outline-[#0D8278] ${
        portal.fullWidth ? 'md:col-span-2' : ''
      }`}
      style={{ borderColor: '#C8D8DA', borderTop: `6px solid ${portal.accent}` }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = portal.hoverBorder;
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = '#C8D8DA';
      }}
      aria-label={`${portal.action}: ${portal.title}`}
    >
      <span
        aria-hidden="true"
        className="grid h-12 w-12 place-items-center rounded-xl border border-[#C8D8DA] text-2xl ring-1 ring-inset ring-[#C8D8DA]"
        style={{ background: portal.iconBg, color: portal.iconInk }}
      >
        {portal.icon}
      </span>
      <span className="text-lg font-black text-[#173344]">{portal.title}</span>
      <span className="text-sm text-[#425B69]">{portal.description}</span>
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