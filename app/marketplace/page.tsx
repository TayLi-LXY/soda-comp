import { Suspense } from 'react';
import MarketplaceListPage from '@/components/AssetMarketplace/MarketplaceListPage';

export default function MarketplacePage() {
  return (
    <Suspense fallback={null}>
      <MarketplaceListPage />
    </Suspense>
  );
}
