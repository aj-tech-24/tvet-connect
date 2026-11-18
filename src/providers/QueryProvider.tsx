'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// Defer non-critical toast notifications chunk strictly to /login and /admin routes
const LazyToaster = dynamic(
  () => import('sonner').then((mod) => mod.Toaster),
  { ssr: false }
);

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const needsToaster = pathname === '/login' || pathname.startsWith('/admin');

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10 * 60 * 1000, // 10 minutes client cache
            gcTime: 30 * 60 * 1000, // 30 minutes garbage collection
            refetchOnWindowFocus: false,
            refetchOnReconnect: false,
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {needsToaster && (
        <LazyToaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              borderRadius: '0.75rem',
              fontFamily: 'inherit',
            },
          }}
        />
      )}
    </QueryClientProvider>
  );
}
