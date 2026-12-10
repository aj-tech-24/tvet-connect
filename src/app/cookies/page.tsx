import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageShell, { LegalSectionLink } from '@/components/LegalPageShell';

export const metadata: Metadata = {
  title: 'Cookie Policy | TVET-Connect DavSur',
  description:
    'Cookie and browser storage policy for TVET-Connect DavSur. Strictly necessary authentication cookies only — zero advertising or behavioral tracking.',
};

const SECTIONS: LegalSectionLink[] = [
  { id: 'summary', label: '1. Plain-Language Summary' },
  { id: 'inventory', label: '2. Cookie & Storage Inventory' },
  { id: 'what-we-dont-use', label: '3. What We Do Not Use' },
  { id: 'third-party-requests', label: '4. Third-Party Map & Font Requests' },
  { id: 'managing-cookies', label: '5. Managing Cookies in Your Browser' },
];

export default function CookiePolicyPage() {
  return (
    <LegalPageShell
      activePage="cookies"
      eyebrow="Transparency & Browser Storage"
      title="Cookie Policy"
      subtitle="An exact technical inventory of the cookies and local browser storage used by TVET-Connect DavSur — with zero advertising or cross-site tracking."
      lastUpdated="December 2026"
      sections={SECTIONS}
    >
      {/* 1. Plain-Language Summary */}
      <section id="summary" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          1. Plain-Language Summary
        </h2>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs sm:text-sm text-emerald-950">
          <strong>Privacy-First by Default:</strong> Public visitors can browse all Assessment
          Centers, Training Centers, CBTVET Centers, Practitioners, and Beneficiaries charts{' '}
          <strong>without any tracking cookies</strong>. Authentication cookies are only created if
          an authorized administrator signs in at <code className="font-mono">/login</code>.
        </div>
        <p>
          Cookies are small text files stored by your web browser to preserve session state or
          preferences. Because TVET-Connect DavSur uses only strictly necessary cookies for
          administrator security and a single local storage key to remember when you dismiss the
          cookie notice, we do not run invasive advertising consent pop-ups.
        </p>
      </section>

      {/* 2. Cookie & Storage Inventory */}
      <section id="inventory" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          2. Cookie &amp; Storage Inventory
        </h2>
        <p>
          Below is the complete list of first-party cookies and browser storage keys used by this
          application:
        </p>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px]">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Name / Key
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Type
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Category
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Purpose &amp; Scope
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                  sb-*-auth-token
                </td>
                <td className="px-4 py-3 whitespace-nowrap">HTTP Cookie (Supabase SSR)</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white font-semibold text-[11px]">
                    Strictly Necessary
                  </span>
                </td>
                <td className="px-4 py-3 leading-relaxed">
                  Set <strong>only</strong> when an authorized administrator logs in via{' '}
                  <code className="font-mono">/login</code>. Verifies authenticated access to{' '}
                  <code className="font-mono">/admin/*</code> routes and protects against
                  unauthorized modifications. Cleared upon sign-out or session expiration.
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                  tvet_cookie_notice_v1
                </td>
                <td className="px-4 py-3 whitespace-nowrap">localStorage</td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] border border-blue-200 font-semibold text-[11px]">
                    Preference
                  </span>
                </td>
                <td className="px-4 py-3 leading-relaxed">
                  Stores a simple timestamp/flag locally in your browser so the cookie notice banner
                  does not reappear on every page load after you click &ldquo;Understood&rdquo;.
                  Never transmitted to our servers.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. What We Do Not Use */}
      <section id="what-we-dont-use" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          3. What We Do Not Use
        </h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>No Google Analytics, Meta Pixel, TikTok Pixel, or third-party ad trackers.</li>
          <li>No cross-site behavioral retargeting or browser fingerprinting scripts.</li>
          <li>No session replay or keystroke recording tools.</li>
        </ul>
      </section>

      {/* 4. Third-Party Map & Font Requests */}
      <section id="third-party-requests" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          4. Third-Party Map &amp; Font Requests
        </h2>
        <p>
          When you view interactive directory maps or load pages, your browser fetches static assets
          from external infrastructure providers:
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>OpenStreetMap (</strong>
            <code className="text-xs font-mono">tile.openstreetmap.org</code>
            <strong>):</strong> Delivers street map tiles for Assessment Centers, Training
            Centers, and CBTVET Centers.
          </li>
          <li>
            <strong>Google Fonts (</strong>
            <code className="text-xs font-mono">fonts.googleapis.com</code> /{' '}
            <code className="text-xs font-mono">fonts.gstatic.com</code>
            <strong>):</strong> Delivers typography assets (Plus Jakarta Sans, Inter, JetBrains
            Mono).
          </li>
        </ul>
        <p>
          These providers may log standard network telemetry (such as IP address and browser user
          agent) to serve assets reliably and prevent abuse.
        </p>
      </section>

      {/* 5. Managing Cookies */}
      <section id="managing-cookies" className="scroll-mt-24 space-y-3">
        <h2 className="font-display text-lg font-bold text-[#0F172A]">
          5. Managing Cookies in Your Browser
        </h2>
        <p>
          You can clear or block cookies and local storage at any time through your browser
          settings (Chrome, Edge, Firefox, or Safari). Blocking cookies will{' '}
          <strong>not</strong> affect public browsing of the TVET-Connect DavSur directory; however,
          authorized administrators must allow strictly necessary cookies to sign in to the Admin
          Console.
        </p>
        <p className="text-xs text-slate-600">
          See also our{' '}
          <Link href="/privacy" className="font-semibold text-[#1D4ED8] hover:underline">
            Privacy Policy
          </Link>{' '}
          and{' '}
          <Link href="/terms" className="font-semibold text-[#1D4ED8] hover:underline">
            Terms &amp; Conditions
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
