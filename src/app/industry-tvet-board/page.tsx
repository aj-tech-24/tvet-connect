import React from 'react';
import type { Metadata } from 'next';
import IndustryTvetBoardView from '@/components/IndustryTvetBoardView';

export const metadata: Metadata = {
  title: 'Industry TVET Board — Partnerships & Linkages | TVET-Connect DavSur',
  description:
    'Industry TVET Board (ITB) partnerships and linkages in Davao del Sur, featuring Bansalan Coconut Farmers and Workers Multipurpose Cooperative (BCMC) and Davao del Sur Seed Growers Agriculture Cooperative (DASUSEGROW).',
};

export default function IndustryTvetBoardPage() {
  return <IndustryTvetBoardView />;
}
