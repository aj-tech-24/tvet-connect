import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageShell, { LegalSectionLink } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Privacy Policy | TVET-Connect DavSur',
  description:
    'Data Privacy Policy for TVET-Connect DavSur in compliance with the Philippine Data Privacy Act of 2012 (Republic Act No. 10173).',
};

const SECTIONS: LegalSectionLink[] = [
  { id: 'overview', label: '1. Overview & RA 10173 Compliance' },
  { id: 'data-collected', label: '2. Information We Process' },
  { id: 'pii-safeguards', label: '3. Public Directory PII Minimization' },
  { id: 'purpose', label: '4. Purpose & Legal Basis' },
  { id: 'third-parties', label: '5. Infrastructure & Third-Party Services' },
  { id: 'security-retention', label: '6. Security Controls & Retention' },
  { id: 'rights', label: '7. Your Rights Under RA 10173' },
  { id: 'contact', label: '8. Data Corrections & Inquiries' },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      activePage="privacy"
      eyebrow="Data Privacy Act of 2012 (RA 10173)"
      title="Privacy Policy"
      subtitle="How TVET-Connect DavSur collects, protects, masks, and manages public directory records and administrator data in accordance with Republic Act No. 10173."
      lastUpdated="December 2026"
      sections={SECTIONS}
    >
      {/* 1. Overview */}
      <section id="overview" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Overview &amp; RA 10173 Compliance
        </h2>
        <p>
          <strong>TVET-Connect DavSur</strong> is an independent, public-facing directory of
          TESDA-accredited Assessment Centers, Registered Training Centers (TVIs), Community-Based
          TVET (CBTVET) Help Centers, and Certified Competency Assessors &amp; Trainers across Digos
          City and all nine (9) municipalities of Davao del Sur, Philippines.
        </p>
        <p>
          We are committed to protecting personal information in compliance with the{' '}
          <strong>Philippine Data Privacy Act of 2012 (Republic Act No. 10173)</strong>, its
          Implementing Rules and Regulations (IRR), and issuances of the National Privacy Commission
          (NPC). We adhere strictly to the core principles of <em>transparency</em>,{' '}
          <em>legitimate purpose</em>, and <em>proportionality</em>.
        </p>
      </section>

      {/* 2. Information We Process */}
      <section id="data-collected" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Information We Process
        </h2>
        <p>
          TVET-Connect DavSur does <strong>not</strong> require public visitors to create an account,
          submit personal forms, or provide personal data to browse the directory. Data processed by
          the platform falls into four clearly separated categories:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Public Visitors
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              No personal account data is collected. Standard HTTP technical metadata (such as IP
              address for rate-limiting abuse prevention) is processed transiently in server memory
              and is not used for behavioral profiling.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Institutional &amp; LGU Listings
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Business names, institutional addresses, geographic coordinates, official contact
              numbers, accredited qualifications, and designated Center Managers or LGU Focal
              Persons for public verification and inquiry.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Certified Practitioners
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Professional directory details (name, role, designation, affiliation, industry sector,
              accredited qualification, and validity status) published solely to help learners and
              centers verify active TVET practitioners.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0F172A]">
              Beneficiaries Analytics &amp; Admins
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Beneficiary charts display strictly <strong>aggregated statistical counts</strong> per
              barangay and LGU (zero individual beneficiary names). Authorized administrators provide
              email credentials and generate internal audit logs for accountability.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Public Directory PII Minimization */}
      <section id="pii-safeguards" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. Public Directory PII Minimization
        </h2>
        <p>
          In line with RA 10173 data minimization standards, our public APIs (such as{' '}
          <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-800">
            /api/practitioners
          </code>
          ) query dedicated read-only public views that intentionally strip sensitive personal
          identifiers before data ever leaves the server:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-slate-700">
          <li>
            Personal mobile numbers, private email addresses, and home residential addresses of
            assessors and trainers are <strong>never exposed</strong> in public directory responses.
          </li>
          <li>
            Raw accreditation certificate numbers are masked as{' '}
            <span className="font-semibold text-emerald-700">&ldquo;Verified&rdquo;</span> on public
            listings to prevent credential scraping or identity impersonation.
          </li>
          <li>
            Barangay beneficiary figures contain only numeric totals per municipality and barangay —
            no individual learner records are stored or displayed.
          </li>
        </ul>
      </section>

      {/* 4. Purpose & Legal Basis */}
      <section id="purpose" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          4. Purpose &amp; Legal Basis
        </h2>
        <p>We process directory and operational information strictly for the following purposes:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Public Information Access:</strong> Helping Davao del Sur residents locate
            accredited assessment venues, training programs, CBTVET help desks, and certified
            practitioners.
          </li>
          <li>
            <strong>Registry Integrity &amp; Security:</strong> Authenticating authorized directory
            administrators, enforcing API rate limits, and maintaining tamper-evident administrative
            audit logs.
          </li>
          <li>
            <strong>Provincial TVET Transparency:</strong> Presenting aggregated, non-personal
            barangay reach statistics across Davao del Sur LGUs.
          </li>
        </ul>
      </section>

      {/* 5. Third-Party Services */}
      <section id="third-parties" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          5. Infrastructure &amp; Third-Party Services
        </h2>
        <p>
          We do <strong>not</strong> sell, rent, or trade data to advertisers or data brokers, and we
          do not embed third-party ad networks. To deliver core functionality, the application
          connects to:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Supabase (Database &amp; Admin Auth):</strong> Hosts registry records and
            manages secure authentication sessions for authorized administrators.
          </li>
          <li>
            <strong>OpenStreetMap Tile Servers:</strong> When you open interactive center maps,
            your browser fetches map tiles directly from{' '}
            <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono">
              tile.openstreetmap.org
            </code>
            , which receives standard HTTP request data (IP address, user-agent) under the
            OpenStreetMap Privacy Policy.
          </li>
          <li>
            <strong>Google Fonts:</strong> Loads display and body web fonts for clear typography.
          </li>
        </ul>
        <p className="text-xs text-slate-600">
          For complete details on cookies and browser storage, please review our{' '}
          <Link href="/cookies" className="font-semibold text-[#1D4ED8] hover:underline">
            Cookie Policy
          </Link>
          .
        </p>
      </section>

      {/* 6. Security Controls & Retention */}
      <section id="security-retention" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          6. Security Controls &amp; Retention
        </h2>
        <p>
          TVET-Connect DavSur implements layered organizational and technical safeguards, including:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>HTTPS/TLS encryption in transit for all public and administrative traffic.</li>
          <li>
            Role-based access control separating public read-only endpoints from authenticated
            administrative endpoints protected by Edge middleware and server-side session
            verification.
          </li>
          <li>
            Parameterized database queries, strict input sanitization, and per-IP rate limiting on
            public APIs to prevent injection and automated scraping.
          </li>
          <li>
            Administrative audit logs retained for security governance and periodic registry
            reconciliation.
          </li>
        </ul>
      </section>

      {/* 7. Rights Under RA 10173 */}
      <section id="rights" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          7. Your Rights Under RA 10173
        </h2>
        <p>
          If your name, institutional affiliation, or center manager designation appears in this
          directory, you hold the following rights under Section 16 of the Philippine Data Privacy
          Act of 2012:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Right to be Informed:</strong> To know how your directory record is collected
            and displayed.
          </li>
          <li>
            <strong>Right to Access &amp; Rectification:</strong> To inspect your listing and
            request immediate correction of inaccurate, outdated, or misspelled information.
          </li>
          <li>
            <strong>Right to Object, Erasure, or Blocking:</strong> To request the removal or
            suppression of your personal listing from the public directory where no overriding legal
            mandate applies.
          </li>
          <li>
            <strong>Right to File a Complaint:</strong> To lodge concerns with the National Privacy
            Commission (NPC) if you believe your data privacy rights have been violated.
          </li>
        </ul>
      </section>

      {/* 8. Contact */}
      <section id="contact" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          8. Data Corrections &amp; Inquiries
        </h2>
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs sm:text-sm text-slate-700 space-y-2">
          <p>
            To request a directory correction, privacy inquiry, or removal of a practitioner or
            focal-person listing, please coordinate with the{' '}
            <strong>TVET-Connect DavSur Directory Maintainers</strong> or visit the nearest{' '}
            <Link href="/cbtvet-centers" className="font-semibold text-[#1D4ED8] hover:underline">
              CBTVET Help Center
            </Link>{' '}
            in Davao del Sur for local registry assistance.
          </p>
          <p className="text-xs text-slate-500">
            For official TESDA registry updates, accreditations, or certificate verification, please
            contact TESDA directly via{' '}
            <a
              href="https://www.tesda.gov.ph"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1D4ED8] hover:underline font-medium"
            >
              tesda.gov.ph
            </a>
            .
          </p>
        </div>
      </section>
    </LegalPageShell>
  );
}
