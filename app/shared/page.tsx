import { Suspense } from 'react';
import SharedListPage from '@/components/SharedConversations/SharedListPage';

export default function SharedPage() {
  return (
    <Suspense fallback={null}>
      <SharedListPage />
    </Suspense>
  );
}
