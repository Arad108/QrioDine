'use client';

import { useState } from 'react';
import { Button } from '@qriodine/ui';
import { AddPersonDialog, Loaded, Page, PeopleTable, Person, useLoad } from '@qriodine/ui/portal';
import { ME } from '@/lib/types';

export default function StaffPage() {
  const source = useLoad<Person[]>(`${ME}/staff`);
  const [isAdding, setIsAdding] = useState(false);
  return (
    <Page
      title="Staff"
      intro="Staff can handle orders and payments and mark dishes sold out. They cannot change prices, see reports or give refunds."
      actions={
        <Button size="sm" onClick={() => setIsAdding(true)}>
          Add staff
        </Button>
      }
    >
      <Loaded source={source}>
        {(people) => (
          <PeopleTable
            people={people}
            peopleUrl={`${ME}/staff`}
            canManage={({ role }) => role === 'STAFF'}
            onSaved={source.reload}
          />
        )}
      </Loaded>
      {isAdding && (
        <AddPersonDialog
          title="Add staff"
          addUrl={`${ME}/staff`}
          onClose={() => setIsAdding(false)}
          onSaved={source.reload}
        />
      )}
    </Page>
  );
}
