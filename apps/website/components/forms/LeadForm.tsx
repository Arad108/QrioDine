'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Button, Input, Select, Textarea } from '@qriodine/ui';
import { isValidEmail, isValidPhone } from '@qriodine/utils';
import type { LeadFormType } from '@qriodine/types';
import { RESTAURANT_TYPES } from '@/lib/content';
import { PAGE_CTAS } from '@/lib/ctas';

type FormState = 'idle' | 'loading' | 'success' | 'error' | 'not-configured';

export function LeadForm({ type }: { type: LeadFormType }) {
  const [state, setState] = useState<FormState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const isDemo = type === 'demo';

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const payload: Record<string, string> = { type };
    fd.forEach((v, k) => {
      payload[k] = String(v);
    });

    const fieldErrors: Record<string, string> = {};
    if (!payload.name?.trim()) fieldErrors.name = 'Name is required';
    if (!payload.email?.trim() || !isValidEmail(payload.email)) fieldErrors.email = 'Valid email required';
    if (isDemo) {
      if (!payload.restaurant?.trim()) fieldErrors.restaurant = 'Restaurant name required';
      if (!payload.phone?.trim() || !isValidPhone(payload.phone)) fieldErrors.phone = 'Valid phone required';
      if (!payload.city?.trim()) fieldErrors.city = 'City required';
      if (!payload.restaurantType) fieldErrors.restaurantType = 'Select restaurant type';
    } else {
      if (!payload.subject?.trim()) fieldErrors.subject = 'Subject required';
      if (!payload.message?.trim()) fieldErrors.message = 'Message required';
    }
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      return;
    }
    setErrors({});
    setState('loading');

    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setState('success');
        form.reset();
      } else if (res.status === 503) {
        setState('not-configured');
        setErrorMessage(data.message ?? 'Lead service not configured.');
      } else {
        setState('error');
        setErrorMessage(data.message ?? 'Submission failed. Please try again.');
      }
    } catch {
      setState('error');
      setErrorMessage('Network error. Please try again.');
    }
  }

  if (state === 'success') {
    return (
      <motion.div
        className="rounded-2xl border border-[var(--color-success)]/30 bg-[var(--color-success)]/10 p-8 text-center"
        initial={{ opacity: 0, scale: 0.95, filter: 'blur(6px)' }}
        animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      >
        <h2 className="font-heading text-xl font-semibold text-[var(--color-white)]">
          {isDemo ? 'Demo request received' : 'Message sent'}
        </h2>
        <p className="mt-2 text-[var(--color-soft-gray)]">Our team will follow up shortly.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild><Link href={PAGE_CTAS.successHome.href!}>{PAGE_CTAS.successHome.label}</Link></Button>
          <Button asChild variant="outline"><Link href={PAGE_CTAS.successFeatures.href!}>{PAGE_CTAS.successFeatures.label}</Link></Button>
        </div>
      </motion.div>
    );
  }

  if (state === 'not-configured') {
    return (
      <div className="rounded-2xl border border-[var(--color-warning)]/30 bg-[var(--color-warning)]/10 p-8">
        <h2 className="font-heading text-xl font-semibold">Form service not configured</h2>
        <p className="mt-2 text-[var(--color-soft-gray)]">{errorMessage}</p>
        <p className="mt-2 text-sm text-[var(--color-medium-gray)]">
          In development, submissions are saved locally when no webhook is set.
        </p>
        <Button className="mt-4" onClick={() => setState('idle')}>Try again</Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-xl" noValidate>
      {state === 'error' && (
        <p className="rounded-lg bg-[var(--color-error)]/10 p-3 text-sm text-[var(--color-error)]">{errorMessage}</p>
      )}
      <Input name="name" label="Name" required error={errors.name} disabled={state === 'loading'} />
      {isDemo && (
        <>
          <Input name="restaurant" label="Restaurant" required error={errors.restaurant} disabled={state === 'loading'} />
          <Input name="phone" label="Phone" type="tel" required error={errors.phone} disabled={state === 'loading'} />
          <Input name="city" label="City" required error={errors.city} disabled={state === 'loading'} />
          <Select name="restaurantType" label="Restaurant type" options={RESTAURANT_TYPES} error={errors.restaurantType} disabled={state === 'loading'} />
          <Input name="tables" label="Number of tables" disabled={state === 'loading'} />
        </>
      )}
      <Input name="email" label="Email" type="email" required error={errors.email} disabled={state === 'loading'} />
      {!isDemo && (
        <>
          <Input name="phone" label="Phone (optional)" type="tel" disabled={state === 'loading'} />
          <Input name="subject" label="Subject" required error={errors.subject} disabled={state === 'loading'} />
        </>
      )}
      <Textarea name="message" label={isDemo ? 'Message (optional)' : 'Message'} required={!isDemo} error={errors.message} disabled={state === 'loading'} />
      <Button type="submit" disabled={state === 'loading'}>
        {state === 'loading' ? 'Submitting…' : isDemo ? 'Request Demo' : 'Send Message'}
      </Button>
    </form>
  );
}
