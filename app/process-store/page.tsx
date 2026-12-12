import { Suspense } from 'react';
import OrgProcessStorePage from '@/components/OrgProcessStore/OrgProcessStorePage';

export default function ProcessStorePage() {
  return (
    <Suspense fallback={null}>
      <OrgProcessStorePage />
    </Suspense>
  );
}
