import { promises as fs } from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import type { LeadPayload } from '@qriodine/types';

const DATA_DIR = path.join(process.cwd(), 'data');

async function persistLead(payload: LeadPayload) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, 'leads.json');
  let existing: LeadPayload[] = [];
  try {
    const raw = await fs.readFile(file, 'utf8');
    existing = JSON.parse(raw) as LeadPayload[];
  } catch {
    existing = [];
  }
  existing.push({ ...payload, submittedAt: new Date().toISOString() } as LeadPayload & { submittedAt: string });
  await fs.writeFile(file, JSON.stringify(existing, null, 2), 'utf8');
}

function validateDemoFields(body: Record<string, string>): string | null {
  const required = ['name', 'email', 'restaurant', 'phone', 'city', 'restaurantType'] as const;
  for (const field of required) {
    if (!body[field]?.trim()) return `Missing required field: ${field}`;
  }
  return null;
}

function validateContactFields(body: Record<string, string>): string | null {
  const required = ['name', 'email', 'subject', 'message'] as const;
  for (const field of required) {
    if (!body[field]?.trim()) return `Missing required field: ${field}`;
  }
  return null;
}

export async function POST(request: Request) {
  let body: Record<string, string>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Invalid JSON' }, { status: 400 });
  }

  const type = body.type;
  if (type !== 'demo' && type !== 'contact') {
    return NextResponse.json({ message: 'Invalid form type' }, { status: 400 });
  }

  const validationError = type === 'demo' ? validateDemoFields(body) : validateContactFields(body);
  if (validationError) {
    return NextResponse.json({ message: validationError }, { status: 400 });
  }

  const webhook = process.env.LEAD_WEBHOOK_URL;

  if (webhook) {
    try {
      const res = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        try {
          await persistLead({ ...body, type } as LeadPayload);
        } catch {
          // Webhook succeeded; local backup is optional.
        }
        return NextResponse.json({ ok: true, delivered: 'webhook' });
      }
    } catch {
      // Fall through to local persistence when webhook fails.
    }
  }

  try {
    await persistLead({ ...body, type } as LeadPayload);
    return NextResponse.json({ ok: true, stored: 'local' });
  } catch {
    return NextResponse.json(
      {
        message:
          'Lead submission could not be saved. Configure LEAD_WEBHOOK_URL for hosted deployments.',
      },
      { status: 503 },
    );
  }
}
