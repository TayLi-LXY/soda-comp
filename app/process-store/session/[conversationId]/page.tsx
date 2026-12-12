import { Suspense } from 'react';
import OrgProcessSessionPage from '@/components/OrgProcessStore/OrgProcessSessionPage';

type PageProps = {
  params: Promise<{ conversationId: string }> | { conversationId: string };
};

export default async function ProcessStoreSessionPage(props: PageProps) {
  const params = await Promise.resolve(props.params);

  return (
    <Suspense fallback={null}>
      <OrgProcessSessionPage conversationId={params.conversationId} />
    </Suspense>
  );
}
