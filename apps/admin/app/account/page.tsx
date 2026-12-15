import { Card, ChangePasswordForm, Page } from '@qriodine/ui/portal';

export default function AccountPage() {
  return (
    <Page title="My account">
      <Card title="Password" className="max-w-md">
        <ChangePasswordForm />
      </Card>
    </Page>
  );
}
