'use client';

import { useParams } from 'next/navigation';
import { EventFrame, EventProvider } from '../../../components/event-context';
import { Authed } from '../../../components/shell';

export default function EventLayout({ children }: { children: React.ReactNode }) {
  const params = useParams<{ slug: string }>();
  return (
    <Authed>
      <EventProvider slug={params.slug}>
        <EventFrame>{children}</EventFrame>
      </EventProvider>
    </Authed>
  );
}
