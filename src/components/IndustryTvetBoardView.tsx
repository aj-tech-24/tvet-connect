'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import MaterialIcon, { MaterialIconName } from '@/components/MaterialIcon';
import { MOTION_EASE } from '@/components/common/MotionPrimitives';

interface PartnershipArea {
  title: string;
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
        description:
          'Endorsing registered coconut farmers and their dependents for TESDA-funded scholarships in Coconut Production NC II, Organic Agriculture NC II, and Food Processing NC II.',
        icon: 'school',
      },
      {
        title: 'Enterprise-Based Training (EBT)',
        description:
          'Using the cooperative’s farms and processing facilities as hands-on training sites for Supervised Industry Learning (SIL) and Dual Training Systems.',
        icon: 'agriculture',
      },
      {
        title: 'Localized Curriculum & Skills Mapping',
        description:
          'Providing real-time labor data from Bansalan and Davao del Sur so TESDA prioritizes high-demand value-adding skills (e.g., virgin coconut oil, coco coir, and coco sugar processing).',
        icon: 'analytics',
      },
      {
        title: 'Assessment & Trainer Accreditation',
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
        description:
          'Endorsing cooperative members, farm workers, and dependents for TESDA-funded scholarships in Agricultural Crops Production NC I–III, Organic Agriculture Production NC II, and Grains Production NC II.',
        icon: 'school',
      },
      {
        title: 'Enterprise-Based Training (EBT)',
        description:
          'Utilizing DASSGAC’s accredited seed farms, processing plants, and quality-control facilities as hands-on practicum sites for Supervised Industry Learning (SIL) and Dual Training Systems.',
        icon: 'agriculture',
      },
      {
        title: 'Competency & Curriculum Alignment',
        description:
          'Advising TESDA on localized training modules and micro-credentials specific to certified seed production—such as roguing, isolation protocols, seed testing, and post-harvest drying/storage.',
        icon: 'tune',
      },
      {
        title: 'Assessment Center & Trainer Accreditation',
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
  const shouldReduceMotion = useReducedMotion();

  const visiblePartners =
    selectedFilter === 'all'
      ? ITB_PARTNERS
      : ITB_PARTNERS.filter((p) => p.id === selectedFilter);

  return (
    <div className="bg-slate-50 min-h-screen">
      {/* Hero Header */}
      <section className="relative bg-white border-b border-slate-200 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:20px_20px] opacity-35 pointer-events-none"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
          <motion.div
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: MOTION_EASE }}
            className="max-w-3xl"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-[#1D4ED8] text-xs font-semibold mb-4">
              <MaterialIcon name="handshake" className="w-4 h-4 shrink-0" />
              <span>TESDA Circular No. 038, s. 2023 &middot; Industry TVET Board</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
              Industry TVET Board &mdash; Davao del Sur{' '}
              <span className="text-[#1D4ED8]">Partnership and Linkages</span>
            </h1>

            <p className="mt-3 sm:mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
              Showcasing recognized agricultural cooperatives and industry partners in Davao del Sur
              working with TESDA to align skills training, scholarships, Enterprise-Based Training
              (EBT), and competency assessment with real local industry demand.
            </p>
          </motion.div>

          {/* Summary Metrics & Filter Bar */}
          <div className="mt-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-slate-200/80">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium text-slate-700">
                <MaterialIcon name="groups" className="w-4 h-4 text-[#1D4ED8]" />
                <span>2 Recognized Cooperative Partners</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium text-slate-700">
                <MaterialIcon name="fact_check" className="w-4 h-4 text-[#1D4ED8]" />
                <span>5-Year MOA Framework</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-medium text-slate-700">
                <MaterialIcon name="location_on" className="w-4 h-4 text-[#1D4ED8]" />
                <span>Davao del Sur Province</span>
              </span>
            </div>

            {/* Filter Pills */}
            <div
              role="group"
              aria-label="Filter Industry TVET Board partners"
              className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200 self-start sm:self-auto"
            >
              {(
                [
                  { id: 'all', label: 'All Partners (2)' },
                  { id: 'bcmc', label: 'BCMC' },
                  { id: 'dasusegrow', label: 'DASUSEGROW' },
                ] as const
              ).map((tab) => {
                const active = selectedFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Partner Showcase Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
        {visiblePartners.map((partner, idx) => (
          <motion.article
            key={partner.id}
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: idx * 0.08, ease: MOTION_EASE }}
            className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
          >
            {/* Partner Header */}
            <div className="p-6 sm:p-8 border-b border-slate-200 bg-gradient-to-br from-white via-white to-slate-50/80">
              <div className="flex flex-col md:flex-row md:items-center gap-6">
                <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs shrink-0 overflow-hidden mx-auto md:mx-0">
                  <Image
                    src={partner.imageSrc}
                    alt={partner.imageAlt}
                    fill
                    sizes="(max-width: 640px) 112px, 128px"
                    className="object-contain p-1"
                    priority={idx === 0}
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-2.5 text-center md:text-left">
                  <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#1D4ED8] text-white">
                      {partner.acronyms}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                      <MaterialIcon name="location_on" className="w-3.5 h-3.5 text-slate-500" />
                      {partner.location}
                    </span>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                      {partner.establishedOrRegistry}
                    </span>
                  </div>

                  <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
                    {partner.name}
                  </h2>

                  <p className="text-xs sm:text-sm font-medium text-[#1D4ED8]">
                    {partner.sectorTag}
                  </p>

                  <p className="text-sm text-slate-600 leading-relaxed">{partner.overview}</p>
                </div>
              </div>
            </div>

            {/* Partnership Areas */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 mt-0.5">
                    <MaterialIcon name="handshake" className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">
                      ITB Partnership Scope with TESDA Davao del Sur
                    </h3>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                      {partner.partnershipIntro}
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Key Partnership Areas
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {partner.areas.map((area) => (
                    <div
                      key={area.title}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 hover:bg-white hover:border-blue-200 transition-colors p-4 sm:p-5"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 text-[#1D4ED8] flex items-center justify-center shrink-0 shadow-2xs">
                          <MaterialIcon name={area.icon} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-[#0F172A]">{area.title}</h4>
                          <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {area.description}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Priority Qualifications & Skills */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Priority Qualifications &amp; Industry Skills
                </h3>
                <div className="flex flex-wrap gap-2">
                  {partner.qualifications.map((qual) => (
                    <span
                      key={qual}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white border border-slate-200 text-slate-700"
                    >
                      <MaterialIcon name="check" className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      {qual}
                    </span>
                  ))}
                </div>
              </div>

              {/* Formalization Footer */}
              <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                <div className="w-9 h-9 rounded-lg bg-blue-500/20 border border-blue-400/30 text-sky-300 flex items-center justify-center shrink-0">
                  <MaterialIcon name="fact_check" className="w-5 h-5" />
                </div>
                <div className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  <span className="font-semibold text-white">Formalization Pathway: </span>
                  {partner.formalization}
                </div>
              </div>
            </div>
          </motion.article>
        ))}

        {/* Bottom CTA / Cross-navigation */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="text-lg font-bold text-[#0F172A]">
              Explore Accredited Centers &amp; Practitioners in Davao del Sur
            </h2>
            <p className="text-sm text-slate-600">
              Browse registered training institutions, competency assessment venues, and certified
              assessors and trainers across Digos City and all municipalities.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/training-centers"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs sm:text-sm font-semibold transition-colors"
            >
              <MaterialIcon name="school" className="w-4 h-4" />
              <span>Training Centers</span>
            </Link>
            <Link
              href="/assessment-centers"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition-colors"
            >
              <MaterialIcon name="domain" className="w-4 h-4 text-[#1D4ED8]" />
              <span>Assessment Centers</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
