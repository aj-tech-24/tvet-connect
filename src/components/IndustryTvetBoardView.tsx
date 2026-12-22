'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import PageHeader from '@/components/common/PageHeader';
import { MOTION_EASE, SpringSegmentedToggle } from '@/components/common/MotionPrimitives';

interface PartnershipArea {
  title: string;
  shortTitle: string;
  description: string;
  icon: MaterialIconName;
}

interface ItbPartner {
  id: 'bcmc' | 'dasusegrow';
  name: string;
  shortName: string;
  acronyms: string;
  imageSrc: string;
  imageAlt: string;
  location: string;
  establishedOrRegistry: string;
  sectorTag: string;
  overview: string;
  partnershipIntro: string;
  qualifications: string[];
  areas: PartnershipArea[];
  formalization: string;
}

const ITB_PARTNERS: ItbPartner[] = [
  {
    id: 'bcmc',
    name: 'Bansalan Coconut Farmers and Workers Multipurpose Cooperative',
    shortName: 'BCMC',
    acronyms: 'BCMC / BCFWMPC',
    imageSrc: '/BCMC.jpg',
    imageAlt: 'Bansalan Coconut Farmers and Workers Multipurpose Cooperative (BCMC) official seal',
    location: 'Bansalan, Davao del Sur',
    establishedOrRegistry: 'Founded May 1999',
    sectorTag: 'Coconut & Value-Added Agri-Processing',
    overview:
      'The Bansalan Coconut Farmers and Workers Multipurpose Cooperative (BCMC) is an agricultural cooperative based in Bansalan, Davao del Sur, founded in May 1999 to serve coconut farmers and workers across the area.',
    partnershipIntro:
      'A partnership between TESDA Davao del Sur and the Bansalan Coconut Farmers and Workers Multipurpose Cooperative (BCFWMPC) as a recognized Industry TVET Board (ITB) aligns local training with actual coconut industry needs.',
    qualifications: [
      'Coconut Production NC II',
      'Organic Agriculture NC II',
      'Food Processing NC II',
      'Virgin Coconut Oil Processing',
      'Coco Coir & Coco Sugar Processing',
    ],
    areas: [
      {
        title: 'CFIDP Scholarship Delivery',
        shortTitle: 'Scholarships',
        description:
          'Endorsing registered coconut farmers and their dependents for TESDA-funded scholarships in Coconut Production NC II, Organic Agriculture NC II, and Food Processing NC II.',
        icon: 'school',
      },
      {
        title: 'Enterprise-Based Training (EBT)',
        shortTitle: 'Enterprise Training',
        description:
          'Using the cooperative’s farms and processing facilities as hands-on training sites for Supervised Industry Learning (SIL) and Dual Training Systems.',
        icon: 'agriculture',
      },
      {
        title: 'Localized Curriculum & Skills Mapping',
        shortTitle: 'Curriculum & Skills',
        description:
          'Providing real-time labor data from Bansalan and Davao del Sur so TESDA prioritizes high-demand value-adding skills (e.g., virgin coconut oil, coco coir, and coco sugar processing).',
        icon: 'analytics',
      },
      {
        title: 'Assessment & Trainer Accreditation',
        shortTitle: 'Accreditation',
        description:
          'Accrediting BCFWMPC facilities as a Competency Assessment Center and qualifying veteran members as TESDA-certified trainers and assessors.',
        icon: 'verified',
      },
    ],
    formalization:
      'To formalize this under TESDA Circular No. 038, s. 2023, the cooperative submits a Letter of Intent and CDA registration documents to the TESDA Davao del Sur Provincial Office to sign a 5-year Memorandum of Agreement (MOA).',
  },
  {
    id: 'dasusegrow',
    name: 'Davao del Sur Seed Growers Agriculture Cooperative',
    shortName: 'DASUSEGROW',
    acronyms: 'DASUSEGROW / DASSGAC',
    imageSrc: '/DSSGAC.jpg',
    imageAlt: 'Davao del Sur Seed Growers Agriculture Cooperative (DASUSEGROW) official seal',
    location: 'Davao del Sur',
    establishedOrRegistry: 'CDA Region XI Registered • DA Region XI Partner',
    sectorTag: 'Certified Seed Production & Post-Harvest',
    overview:
      'Davao del Sur Seed Growers Agriculture Cooperative (DASUSEGROW) is an agricultural cooperative in Davao del Sur focused on producing and supplying quality seeds—especially certified and hybrid rice seeds—along with post-harvest processing services. It is registered with the Cooperative Development Authority (CDA) Region XI and works closely with the Department of Agriculture (DA) Region XI and the provincial government.',
    partnershipIntro:
      'A partnership between TESDA Davao del Sur and the Davao del Sur Seed Growers Agriculture Cooperative (DASSGAC) as a recognized Industry TVET Board (ITB) bridges local seed production standards with provincial technical-vocational training.',
    qualifications: [
      'Agricultural Crops Production NC I–III',
      'Organic Agriculture Production NC II',
      'Grains Production NC II',
      'Roguing & Isolation Protocols',
      'Seed Testing & Post-Harvest Drying/Storage',
    ],
    areas: [
      {
        title: 'Specialized Scholarship Delivery',
        shortTitle: 'Scholarships',
        description:
          'Endorsing cooperative members, farm workers, and dependents for TESDA-funded scholarships in Agricultural Crops Production NC I–III, Organic Agriculture Production NC II, and Grains Production NC II.',
        icon: 'school',
      },
      {
        title: 'Enterprise-Based Training (EBT)',
        shortTitle: 'Enterprise Training',
        description:
          'Utilizing DASSGAC’s accredited seed farms, processing plants, and quality-control facilities as hands-on practicum sites for Supervised Industry Learning (SIL) and Dual Training Systems.',
        icon: 'agriculture',
      },
      {
        title: 'Competency & Curriculum Alignment',
        shortTitle: 'Curriculum Alignment',
        description:
          'Advising TESDA on localized training modules and micro-credentials specific to certified seed production—such as roguing, isolation protocols, seed testing, and post-harvest drying/storage.',
        icon: 'tune',
      },
      {
        title: 'Assessment Center & Trainer Accreditation',
        shortTitle: 'Accreditation',
        description:
          'Accrediting DASSGAC facilities as official TESDA Competency Assessment Centers and qualifying experienced seed growers and technicians as certified trainers and assessors.',
        icon: 'verified',
      },
    ],
    formalization:
      'To formalize this under TESDA Circular No. 038, s. 2023, DASSGAC submits a Letter of Intent and CDA registration documents to the TESDA Davao del Sur Provincial Office to execute a 5-year Memorandum of Agreement (MOA).',
  },
];

type PartnerFilter = 'all' | 'bcmc' | 'dasusegrow';

export default function IndustryTvetBoardView() {
  const [selectedFilter, setSelectedFilter] = useState<PartnerFilter>('all');
  const [activePillars, setActivePillars] = useState<Record<ItbPartner['id'], number>>({
    bcmc: 0,
    dasusegrow: 0,
  });
  const shouldReduceMotion = useReducedMotion();

  const visiblePartners =
    selectedFilter === 'all'
      ? ITB_PARTNERS
      : ITB_PARTNERS.filter((p) => p.id === selectedFilter);

  return (
    <div className="bg-[#E9EEF5] min-h-screen">
      {/* Unified Page Header */}
      <PageHeader
        eyebrow="TESDA Circular No. 038, s. 2023 · Industry TVET Board"
        eyebrowIcon="handshake"
        title="Industry TVET Board"
        subtitle="Recognized agricultural cooperatives and industry partners in Davao del Sur working with TESDA on skills training, scholarships, EBT, and assessment."
        rightSlot={
          <SpringSegmentedToggle<PartnerFilter>
            layoutId="itb-partner-filter-pill"
            ariaLabel="Filter Industry TVET Board partners"
            value={selectedFilter}
            onChange={setSelectedFilter}
            variant="blue"
            size="sm"
            dark
            options={[
              { id: 'all', label: 'All Partners (2)' },
              { id: 'bcmc', label: 'BCMC' },
              { id: 'dasusegrow', label: 'DASUSEGROW' },
            ]}
          />
        }
        subBar={
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F8FAFC] border border-slate-300/80 font-medium text-slate-800">
              <MaterialIcon name="groups" className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>2 Recognized Cooperative Partners</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F8FAFC] border border-slate-300/80 font-medium text-slate-800">
              <MaterialIcon name="fact_check" className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>5-Year MOA Framework</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#F8FAFC] border border-slate-300/80 font-medium text-slate-800">
              <MaterialIcon name="location_on" className="w-3.5 h-3.5 text-[#1D4ED8]" />
              <span>Davao del Sur Province</span>
            </span>
          </div>
        }
      />

      {/* Partner Showcase Cards (4/8 Editorial Split) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {visiblePartners.map((partner, idx) => {
          const activeIdx = activePillars[partner.id] ?? 0;
          const activeArea = partner.areas[activeIdx] || partner.areas[0];

          return (
            <motion.article
              key={partner.id}
              initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: idx * 0.05, ease: MOTION_EASE }}
              className="bg-[#F8FAFC] rounded-lg border border-slate-300/90 shadow-xs overflow-hidden"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* LEFT PROFILE COLUMN (4 Cols — Strong Secondary Slate-Navy Anchor) */}
                <div className="lg:col-span-4 bg-[#0F172A] text-[#F8FAFC] lg:border-r border-b lg:border-b-0 border-slate-800 p-5 sm:p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    <div className="flex items-start gap-3.5">
                      <div className="relative w-16 h-16 rounded-md border border-slate-700 bg-[#F8FAFC] p-1.5 shrink-0 overflow-hidden shadow-2xs">
                        <Image
                          src={partner.imageSrc}
                          alt={partner.imageAlt}
                          fill
                          sizes="64px"
                          className="object-contain p-1"
                          priority={idx === 0}
                        />
                      </div>
                      <div className="min-w-0">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#1D4ED8] text-[#F8FAFC]">
                          {partner.acronyms}
                        </span>
                        <h2 className="font-display text-base sm:text-lg font-bold text-[#F8FAFC] leading-snug mt-1">
                          {partner.name}
                        </h2>
                      </div>
                    </div>

                    <dl className="divide-y divide-slate-800 border-y border-slate-800 text-xs">
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-slate-400 font-medium shrink-0">Location</dt>
                        <dd className="text-slate-100 font-semibold text-right">{partner.location}</dd>
                      </div>
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-slate-400 font-medium shrink-0">Registry</dt>
                        <dd className="text-slate-200 text-right">{partner.establishedOrRegistry}</dd>
                      </div>
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-slate-400 font-medium shrink-0">Focus Sector</dt>
                        <dd className="text-sky-400 font-semibold text-right">{partner.sectorTag}</dd>
                      </div>
                      <div className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-slate-400 font-medium shrink-0">MOA Term</dt>
                        <dd className="text-slate-100 font-mono font-semibold text-right tabular-nums">
                          5 Years &middot; Circ. 038
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Clickable Priority Qualifications Checklist */}
                  <div>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                      Priority Qualifications
                    </h3>
                    <div className="space-y-1.5">
                      {partner.qualifications.map((qual) => (
                        <Link
                          key={qual}
                          href={`/training-centers?q=${encodeURIComponent(qual)}`}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#1E293B] border border-slate-700 hover:border-sky-400/60 hover:bg-[#1D4ED8] text-xs font-medium text-slate-100 transition-colors group"
                        >
                          <span className="truncate">{qual}</span>
                          <MaterialIcon
                            name="north_east"
                            className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#F8FAFC] shrink-0"
                          />
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>

                {/* RIGHT EDITORIAL COLUMN (8 Cols) */}
                <div className="lg:col-span-8 bg-[#F8FAFC] p-5 sm:p-6 flex flex-col justify-between gap-5">
                  {/* Overview & Scope */}
                  <div className="space-y-3">
                    <p className="text-sm text-slate-700 leading-relaxed">{partner.overview}</p>
                    <p className="border-l-2 border-slate-300 pl-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {partner.partnershipIntro}
                    </p>
                  </div>

                  {/* Interactive Tabbed Partnership Pillars */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Key Partnership Areas
                      </h3>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        0{activeIdx + 1} / 0{partner.areas.length}
                      </span>
                    </div>

                    <div
                      role="tablist"
                      aria-label={`${partner.shortName} partnership areas`}
                      className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x pb-0.5"
                    >
                      {partner.areas.map((area, areaIdx) => {
                        const isActive = areaIdx === activeIdx;
                        return (
                          <button
                            key={area.title}
                            role="tab"
                            type="button"
                            aria-selected={isActive}
                            onClick={() =>
                              setActivePillars((prev) => ({
                                ...prev,
                                [partner.id]: areaIdx,
                              }))
                            }
                            className={`h-9 px-3 rounded border text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] shrink-0 snap-start cursor-pointer ${
                              isActive
                                ? 'bg-[#0F172A] text-[#F8FAFC] border-[#0F172A]'
                                : 'bg-[#EEF3F9] text-slate-800 border-slate-300 hover:bg-[#E4EBF3]'
                            }`}
                          >
                            <MaterialIcon
                              name={area.icon}
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isActive ? 'text-sky-400' : 'text-slate-500'
                              }`}
                            />
                            <span>{area.shortTitle}</span>
                          </button>
                        );
                      })}
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${partner.id}-pillar-${activeIdx}`}
                        initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                        transition={{ duration: shouldReduceMotion ? 0.01 : 0.18, ease: MOTION_EASE }}
                        className="rounded-lg border border-slate-300/80 bg-[#EEF3F9] p-4 sm:p-5 flex items-start gap-3.5"
                      >
                        <div className="w-9 h-9 rounded bg-[#0F172A] border border-slate-800 text-sky-400 flex items-center justify-center shrink-0 shadow-2xs">
                          <MaterialIcon name={activeArea.icon} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-slate-950">{activeArea.title}</h4>
                          <p className="mt-1 text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {activeArea.description}
                          </p>
                        </div>
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* Light 3-Step Formalization Pathway */}
                  <div className="rounded-lg border border-slate-300/90 border-l-[3px] border-l-[#0F172A] bg-[#EEF3F9] p-4 space-y-2.5">
                    <h3 className="text-[11px] font-bold text-slate-900 uppercase tracking-wider">
                      Formalization Pathway &middot; TESDA Circular No. 038, s. 2023
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {[
                        { step: '01', title: 'Letter of Intent', desc: 'Submitted to TESDA DavSur' },
                        { step: '02', title: 'CDA Registration', desc: 'Cooperative verification' },
                        { step: '03', title: '5-Year MOA', desc: 'Formal ITB execution' },
                      ].map((item) => (
                        <div
                          key={item.step}
                          className="rounded bg-[#F8FAFC] border border-slate-300/80 px-3 py-2 flex items-start gap-2"
                        >
                          <span className="font-mono text-[11px] font-bold text-[#1D4ED8] tabular-nums shrink-0 mt-0.5">
                            {item.step}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 leading-tight">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 leading-snug">
                              {item.desc}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{partner.formalization}</p>
                  </div>
                </div>
              </div>
            </motion.article>
          );
        })}

        {/* Bottom CTA / Cross-navigation */}
        <div className="rounded-lg border border-slate-800 bg-[#0F172A] text-[#F8FAFC] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-sm">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base sm:text-lg font-bold text-[#F8FAFC]">
              Explore Accredited Centers &amp; Practitioners in Davao del Sur
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Browse registered training institutions, competency assessment venues, and certified
              assessors and trainers across Digos City and all municipalities.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/training-centers"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#1D4ED8] hover:bg-[#1E40AF] text-[#F8FAFC] text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
            >
              <MaterialIcon name="school" className="w-4 h-4" />
              <span>Training Centers</span>
            </Link>
            <Link
              href="/assessment-centers"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-slate-700 bg-[#1E293B] hover:bg-slate-700 text-slate-100 text-xs sm:text-sm font-semibold transition-all active:scale-[0.98]"
            >
              <MaterialIcon name="domain" className="w-4 h-4 text-sky-400" />
              <span>Assessment Centers</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
