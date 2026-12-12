import { Suspense } from 'react';
import MarketplaceDetailPage from '@/components/AssetMarketplace/MarketplaceDetailPage';

export default function MarketplaceAssetPage() {
  return (
    <Suspense fallback={null}>
      <MarketplaceDetailPage />
    </Suspense>
  );
}
