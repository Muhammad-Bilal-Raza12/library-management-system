'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { User } from '@/types/auth';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(120),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
});

type ProfileValues = z.infer<typeof profileSchema>;

export default function ProfilePage() {
  const { user, isLoading, refetchUser } = useAuth();
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
  });

  useEffect(() => {
    if (user) {
      reset({
        name: user.name,
        phone: user.memberProfile?.phone ?? '',
        address: user.memberProfile?.address ?? '',
      });
    }
  }, [user, reset]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading account details...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="info" title="Sign in required">
          Please{' '}
          <Link href="/login" className="font-semibold underline">
            sign in
          </Link>{' '}
          to view or edit your library profile.
        </Alert>
      </div>
    );
  }

  const onSubmit = async (values: ProfileValues) => {
    setServerError(null);
    setSavedMessage(null);
    try {
      await apiRequest<User>('/me', {
        method: 'PUT',
        body: JSON.stringify({
          name: values.name,
          phone: values.phone || null,
          address: values.address || null,
        }),
      });
      await refetchUser();
      setSavedMessage('Your profile changes have been saved.');
    } catch (err) {
      setServerError(
        err instanceof ApiClientError ? err.message : 'Could not save profile changes.',
      );
    }
  };

  const expiryDate = user.memberProfile
    ? new Date(user.memberProfile.membershipExpiry).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <h1 className="font-serif text-xl font-semibold text-ink-primary">Account &amp; Profile</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Keep your contact information current for due-date reminders and hold notices.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            {serverError && <Alert tone="error">{serverError}</Alert>}
            {savedMessage && <Alert tone="success">{savedMessage}</Alert>}

            <Input
              label="Full name"
              error={errors.name?.message}
              {...register('name')}
            />

            {user.memberProfile && (
              <>
                <Input
                  label="Phone number"
                  type="tel"
                  error={errors.phone?.message}
                  {...register('phone')}
                />
                <Input
                  label="Mailing address"
                  error={errors.address?.message}
                  {...register('address')}
                />
              </>
            )}

            <Button type="submit" isLoading={isSubmitting}>
              Save changes
            </Button>
          </form>
        </div>

        <aside className="lg:col-span-5 lg:col-start-8">
          <div className="rounded-md border border-border-subtle bg-bg-surface p-5">
            <h2 className="font-serif text-lg font-semibold text-ink-primary">Library Card</h2>
            <dl className="mt-4 divide-y divide-border-subtle text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Email</dt>
                <dd className="font-medium text-ink-primary">{user.email}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Role</dt>
                <dd className="font-mono text-xs uppercase text-ink-primary">{user.role}</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-ink-secondary">Account status</dt>
                <dd>
                  <StatusChip
                    tone={user.status === 'active' ? 'available' : 'overdue'}
                    label={user.status === 'active' ? 'Active' : 'Suspended'}
                  />
                </dd>
              </div>
              {user.memberProfile && (
                <>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-ink-secondary">Member number</dt>
                    <dd className="font-mono font-medium text-ink-primary">
                      {user.memberProfile.memberNo}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-ink-secondary">Membership valid through</dt>
                    <dd className="font-medium text-ink-primary">{expiryDate}</dd>
                  </div>
                </>
              )}
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
