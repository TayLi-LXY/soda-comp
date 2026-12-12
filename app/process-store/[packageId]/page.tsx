import { Suspense } from 'react';
import OrgProcessDetailPage from '@/components/OrgProcessStore/OrgProcessDetailPage';

type PageProps = {
  params: Promise<{ packageId: string }> | { packageId: string };
  searchParams?: Promise<{ v?: string }> | { v?: string };
};

export default async function ProcessStoreDetailPage(props: PageProps) {
  const params = await Promise.resolve(props.params);
  const searchParams = await Promise.resolve(props.searchParams || {});

  return (
    <Suspense fallback={null}>
      <OrgProcessDetailPage
        packageId={params.packageId}
        initialVersion={searchParams.v}
      />
    </Suspense>
  );
}
