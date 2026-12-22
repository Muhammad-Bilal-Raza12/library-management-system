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
import { PageHeaderSkeleton } from '@/components/ui/Skeleton';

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
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="info" title="Sign in required">
          Please{' '}
          <Link href="/login" className="font-semibold underline">
            sign in
          </Link>{' '}
          to view or edit your profile.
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="border-b border-line pb-6">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          Profile
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Keep your contact details current for due date reminders and hold notices.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="space-y-4 lg:col-span-6"
        >
          {serverError && <Alert tone="error">{serverError}</Alert>}
          {savedMessage && <Alert tone="success">{savedMessage}</Alert>}

          <Input label="Full name" error={errors.name?.message} {...register('name')} />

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

          <div className="pt-2">
            <Button type="submit" isLoading={isSubmitting}>
              Save changes
            </Button>
          </div>
        </form>

        <aside className="lg:col-span-5 lg:col-start-8">
          <h2 className="font-display text-xl font-bold text-ink">Library card</h2>
          <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="text-ink-muted">Email</dt>
              <dd className="break-all font-semibold text-ink">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-ink-muted">Role</dt>
              <dd className="capitalize font-semibold text-ink">{user.role}</dd>
            </div>
            <div className="flex items-center justify-between py-3">
              <dt className="text-ink-muted">Status</dt>
              <dd>
                <StatusChip
                  tone={user.status === 'active' ? 'available' : 'overdue'}
                  label={user.status === 'active' ? 'Active' : 'Suspended'}
                />
              </dd>
            </div>
            {user.memberProfile && (
              <>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-ink-muted">Member number</dt>
                  <dd className="font-semibold text-ink num-tabular">
                    {user.memberProfile.memberNo}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-3">
                  <dt className="text-ink-muted">Valid through</dt>
                  <dd className="font-semibold text-ink">{expiryDate}</dd>
                </div>
              </>
            )}
          </dl>
        </aside>
      </div>
    </div>
  );
}
