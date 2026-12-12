import { Suspense } from 'react';
import SharedDetailPage from '@/components/SharedConversations/SharedDetailPage';

export default function SharedDetailRoutePage() {
  return (
    <Suspense fallback={null}>
      <SharedDetailPage />
    </Suspense>
  );
}
