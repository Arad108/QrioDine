import { Page } from '@qriodine/ui/portal';
import { ActivityList } from '@/components/ActivityList';

export default function ActivityPage() {
  return (
    <Page title="Activity" intro="The last 200 important changes, across all restaurants.">
      <ActivityList />
    </Page>
  );
}
