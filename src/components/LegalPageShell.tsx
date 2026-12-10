import React from 'react';
import Link from 'next/link';
import MaterialIcon from '@/components/MaterialIcon';

export interface LegalSectionLink {
  id: string;
  label: string;
}

interface LegalPageShellProps {
  activePage: 'privacy' | 'cookies' | 'terms';
  eyebrow: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  sections: LegalSectionLink[];
  children: React.ReactNode;
}

const LEGAL_NAV = [
  { id: 'privacy', label: 'Privacy Policy', href: '/privacy' },
  { id: 'cookies', label: 'Cookie Policy', href: '/cookies' },
  { id: 'terms', label: 'Terms & Conditions', href: '/terms' },
] as const;

export default function LegalPageShell({
  activePage,
  eyebrow,
  title,
  subtitle,
  lastUpdated,
  sections,
  children,
}: LegalPageShellProps) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      {/* Top 30% Deep Slate Header Band */}
      <section className="bg-[#0F172A] text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
            >
              <MaterialIcon name="arrow_back" className="w-4 h-4" />
              <span>Back to Directory</span>
            </Link>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700 text-[11px] font-mono text-slate-300">
              <MaterialIcon name="verified" className="w-3.5 h-3.5 text-blue-400" />
              <span>Effective / Updated: {lastUpdated}</span>
            </span>
          </div>

          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-blue-400 mb-2">
            {eyebrow}
          </p>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
            {title}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
            {subtitle}
          </p>

          {/* Cross-policy navigation pills */}
          <nav
            aria-label="Legal policy navigation"
            className="mt-6 flex flex-wrap items-center gap-2"
          >
            {LEGAL_NAV.map((item) => {
              const isActive = item.id === activePage;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-700/80'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* Main Content + Sticky Sidebar TOC */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Sticky Table of Contents (Desktop) */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-24">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-2xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">
                On this page
              </p>
              <ul className="space-y-2 text-xs">
                {sections.map((sec) => (
                  <li key={sec.id}>
                    <a
                      href={`#${sec.id}`}
                      className="block text-slate-600 hover:text-[#1D4ED8] transition-colors leading-snug"
                    >
                      {sec.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </aside>

          {/* Policy Document Body */}
          <article className="lg:col-span-9 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-2xs space-y-8 text-sm text-slate-700 leading-relaxed">
            {children}
          </article>
        </div>
      </div>
    </div>
  );
}
