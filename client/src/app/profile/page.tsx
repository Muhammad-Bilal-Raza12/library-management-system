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
          <Link href="/login" className="body-4 underline">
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
    <div className="mx-auto max-w-page px-4 py-10 md:px-8 md:py-12">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="surface-card p-6 md:p-8 lg:col-span-6">
          <h1 className="heading-4 text-txt-primary">Account &amp; Profile</h1>
          <p className="mt-2 body-6 text-txt-secondary">
            Keep your contact information current for due date reminders and hold notices.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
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

            <Button type="submit" isLoading={isSubmitting}>
              Save changes
            </Button>
          </form>
        </div>

        <aside className="lg:col-span-5 lg:col-start-8">
          <div className="surface-card p-6">
            <h2 className="heading-6 text-txt-primary">Library card</h2>
            <dl className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2 py-3 body-6">
                <dt className="text-txt-secondary">Email</dt>
                <dd className="break-all body-5 text-txt-primary">{user.email}</dd>
              </div>
              <div className="divider-h" />
              <div className="flex items-center justify-between py-3 body-6">
                <dt className="text-txt-secondary">Role</dt>
                <dd className="data-mono caption-3 uppercase text-txt-primary">{user.role}</dd>
              </div>
              <div className="divider-h" />
              <div className="flex items-center justify-between py-3 body-6">
                <dt className="text-txt-secondary">Account status</dt>
                <dd>
                  <StatusChip
                    tone={user.status === 'active' ? 'available' : 'overdue'}
                    label={user.status === 'active' ? 'Active' : 'Suspended'}
                  />
                </dd>
              </div>
              {user.memberProfile && (
                <>
                  <div className="divider-h" />
                  <div className="flex items-center justify-between py-3 body-6">
                    <dt className="text-txt-secondary">Member number</dt>
                    <dd className="data-mono body-5 text-txt-primary">
                      {user.memberProfile.memberNo}
                    </dd>
                  </div>
                  <div className="divider-h" />
                  <div className="flex items-center justify-between py-3 body-6">
                    <dt className="text-txt-secondary">Membership valid through</dt>
                    <dd className="body-5 text-txt-primary">{expiryDate}</dd>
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
