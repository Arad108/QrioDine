import { HeroSection } from '@/components/sections/HeroSection';
import { BeforeAfterSection } from '@/components/sections/BeforeAfterSection';
import { ModuleExplorer } from '@/components/sections/ModuleExplorer';
import { PhoneDemo } from '@/components/sections/PhoneDemo';
import { TrustSection } from '@/components/sections/TrustSection';
import { PageCta } from '@/components/PageCta';
import { PAGE_CTAS } from '@/lib/ctas';

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <BeforeAfterSection />
      <ModuleExplorer />
      <PhoneDemo />
      <TrustSection />
      <PageCta
        primary={PAGE_CTAS.homePrimary}
        secondary={PAGE_CTAS.exploreFeatures}
      />
    </>
  );
}
