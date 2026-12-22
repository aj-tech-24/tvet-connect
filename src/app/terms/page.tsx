import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageShell, { LegalSectionLink } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Terms & Conditions | TVET-Connect DavSur',
  description:
    'Terms of Use, non-affiliation disclaimer, data verification guidelines, and acceptable use policy for TVET-Connect DavSur.',
};

const SECTIONS: LegalSectionLink[] = [
  { id: 'acceptance', label: '1. Acceptance of Terms' },
  { id: 'non-affiliation', label: '2. Independent & Unofficial Status' },
  { id: 'accuracy', label: '3. Data Accuracy & Verification' },
  { id: 'acceptable-use', label: '4. Acceptable Use & API Protection' },
  { id: 'intellectual-property', label: '5. Intellectual Property & Attribution' },
  { id: 'liability', label: '6. Limitation of Liability' },
  { id: 'changes', label: '7. Updates to These Terms' },
];

export default function TermsConditionsPage() {
  return (
    <LegalPageShell
      activePage="terms"
      eyebrow="Terms of Use & Disclaimers"
      title="Terms & Conditions"
      subtitle="Rules governing public access, data verification responsibilities, acceptable use, and non-affiliation disclosures for TVET-Connect DavSur."
      lastUpdated="December 2026"
      sections={SECTIONS}
    >
      {/* 1. Acceptance */}
      <section id="acceptance" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Acceptance of Terms
        </h2>
        <p>
          By accessing or using <strong>TVET-Connect DavSur</strong>, you agree to be bound by these
          Terms &amp; Conditions, our{' '}
          <Link href="/privacy" className="font-semibold text-[#1D4ED8] hover:underline">
            Privacy Policy
          </Link>
          , and our{' '}
          <Link href="/cookies" className="font-semibold text-[#1D4ED8] hover:underline">
            Cookie Policy
          </Link>
          . If you do not agree with any part of these terms, please discontinue use of the site.
        </p>
      </section>

      {/* 2. Non-Affiliation */}
      <section id="non-affiliation" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Independent &amp; Unofficial Status
        </h2>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs sm:text-sm text-amber-950">
          <strong>Important Notice:</strong> TVET-Connect DavSur is an{' '}
          <strong>independent, unofficial public directory</strong> created to improve local
          discoverability of technical-vocational education and training (TVET) opportunities in
          Davao del Sur. It is <strong>not</strong> an official website of the Technical Education
          and Skills Development Authority (TESDA).
        </div>
        <p>
          References to TESDA, National Certificates (NC I–IV), WTR/RTP registrations, and
          accreditation statuses are provided strictly for informational and directory indexing
          purposes. Official policies, enrollments, assessment bookings, and certificate
          verifications remain solely under TESDA and the respective accredited institutions.
        </p>
      </section>

      {/* 3. Data Accuracy */}
      <section id="accuracy" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. Data Accuracy &amp; Verification
        </h2>
        <p>
          While directory maintainers periodically import and reconcile registry records from
          published TMIS datasets and LGU submissions, accreditation validity dates, center
          managers, contact numbers, map coordinates, and training schedules may change without
          prior notice.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Always confirm assessment schedules, slot availability, fees, and current accreditation
            status directly with the Assessment Center, Training Institution, or local{' '}
            <Link href="/cbtvet-centers" className="font-semibold text-[#1D4ED8] hover:underline">
              CBTVET Help Center
            </Link>
            .
          </li>
          <li>
            Map pins are geocoded from street addresses and Plus Codes and are intended as
            wayfinding aids; verify exact venue landmarks before traveling.
          </li>
        </ul>
      </section>

      {/* 4. Acceptable Use */}
      <section id="acceptable-use" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          4. Acceptable Use &amp; API Protection
        </h2>
        <p>You agree to use TVET-Connect DavSur lawfully and responsibly. You must not:</p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Deploy automated scrapers, bots, or high-frequency scripts that exceed our API rate
            limits or degrade service availability for other visitors.
          </li>
          <li>
            Attempt to bypass authentication, probe administrative endpoints (
            <code className="text-xs font-mono">/admin/*</code>,{' '}
            <code className="text-xs font-mono">/api/admin/*</code>), or harvest practitioner
            records for unsolicited marketing or spam.
          </li>
          <li>
            Misrepresent data obtained from this directory as an official TESDA certification or
            government endorsement.
          </li>
        </ul>
        <p>
          We reserve the right to rate-limit, block, or log abusive network traffic to preserve
          platform security and availability.
        </p>
      </section>

      {/* 5. IP & Attribution */}
      <section id="intellectual-property" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          5. Intellectual Property &amp; Attribution
        </h2>
        <p>
          The TVET-Connect DavSur source code, user interface and experience (UI/UX) design,
          analytics visualizations, database architecture, and original creative assets are the
          exclusive intellectual property of <strong>Arvin Joy M. Pangalo</strong> (&copy; 2026
          Arvin Joy M. Pangalo. All Rights Reserved.), protected under{' '}
          <strong>Republic Act No. 8293 (Intellectual Property Code of the Philippines)</strong> and
          applicable international copyright treaties. No portion of the platform code or original
          design may be copied, reproduced, modified, redistributed, or commercially exploited
          without prior written permission from the copyright holder.
        </p>
        <p>
          Third-party open-source packages remain governed by their respective licenses. Interactive
          street map data is provided by{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#1D4ED8] hover:underline font-medium"
          >
            OpenStreetMap contributors
          </a>{' '}
          under the Open Database License (ODbL). Public institutional records, third-party
          institution names, official seals, and trademarks remain the property of their respective
          owners.
        </p>
      </section>

      {/* 6. Limitation of Liability */}
      <section id="liability" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          6. Limitation of Liability
        </h2>
        <p>
          TVET-Connect DavSur is provided on an <strong>&ldquo;as-is&rdquo;</strong> and{' '}
          <strong>&ldquo;as-available&rdquo;</strong> basis without warranties of any kind, express
          or implied. To the fullest extent permitted by Philippine law, the maintainers shall not
          be liable for any direct, indirect, incidental, or consequential damages arising from
          reliance on directory listings, temporary service interruptions, or third-party map
          inaccuracies.
        </p>
      </section>

      {/* 7. Changes */}
      <section id="changes" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          7. Updates to These Terms
        </h2>
        <p>
          We may update these Terms &amp; Conditions periodically to reflect security improvements,
          regulatory guidance, or new directory features. The &ldquo;Effective / Updated&rdquo; date
          at the top of this page indicates the latest revision. Continued use of the platform
          constitutes acceptance of the updated terms.
        </p>
      </section>
    </LegalPageShell>
  );
}
