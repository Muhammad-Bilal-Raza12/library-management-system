'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Copy, Plus } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { StaffShell } from '@/components/layout/StaffShell';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';
import { ConfirmBar } from '@/components/ui/ConfirmBar';
import { PageHeaderSkeleton, TableSkeleton } from '@/components/ui/Skeleton';

interface BookRow {
  id: string;
  isbn: string;
  title: string;
  year: number | null;
  language: string;
  archived: boolean;
  category: { id: string; name: string };
  authors: Array<{ name: string }>;
  totalCopies: number;
  availableCopies: number;
}

interface CatalogMeta {
  categories: Array<{ id: string; name: string; parentName: string | null }>;
}

export default function AcquisitionsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isStaff = user?.role === 'librarian' || user?.role === 'admin';
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [showAddBook, setShowAddBook] = useState(false);
  const [copyBookTarget, setCopyBookTarget] = useState<BookRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<BookRow | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [authorsStr, setAuthorsStr] = useState('');
  const [publisher, setPublisher] = useState('');
  const [year, setYear] = useState('2024');
  const [language, setLanguage] = useState('English');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const [barcode, setBarcode] = useState('');
  const [shelfLocation, setShelfLocation] = useState('');
  const [condition, setCondition] = useState('New');

  const { data: meta } = useQuery({
    queryKey: ['catalog', 'meta'],
    queryFn: async () => (await apiRequest<CatalogMeta>('/books/meta')).data,
    enabled: isStaff,
  });

  const { data: booksRes, isLoading, isError } = useQuery({
    queryKey: ['acquisitions', 'books', search],
    queryFn: () =>
      apiRequest<BookRow[]>(
        `/books?includeArchived=true&limit=30${search ? `&q=${encodeURIComponent(search)}` : ''}`,
      ),
    enabled: isStaff,
  });

  const handleCreateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const authors = authorsStr
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);
      await apiRequest('/books', {
        method: 'POST',
        body: JSON.stringify({
          isbn,
          title,
          authors,
          publisher: publisher || null,
          year: year ? Number(year) : null,
          language,
          categoryId: categoryId || meta?.categories[0]?.id,
          description: description || null,
        }),
      });
      setFeedback({ tone: 'success', text: `Added "${title}" to the catalog.` });
      setIsbn('');
      setTitle('');
      setAuthorsStr('');
      setPublisher('');
      setDescription('');
      setShowAddBook(false);
      queryClient.invalidateQueries({ queryKey: ['acquisitions'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to add title.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!copyBookTarget) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/books/${copyBookTarget.id}/copies`, {
        method: 'POST',
        body: JSON.stringify({ barcode, shelfLocation, condition }),
      });
      setFeedback({
        tone: 'success',
        text: `Copy ${barcode} added to "${copyBookTarget.title}" at ${shelfLocation}.`,
      });
      setBarcode('');
      setShelfLocation('');
      setCopyBookTarget(null);
      queryClient.invalidateQueries({ queryKey: ['acquisitions'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Unable to add physical copy.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!archiveTarget) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest(`/books/${archiveTarget.id}`, { method: 'DELETE' });
      setFeedback({ tone: 'success', text: `Archived "${archiveTarget.title}".` });
      setArchiveTarget(null);
      queryClient.invalidateQueries({ queryKey: ['acquisitions'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not archive title.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <PageHeaderSkeleton />
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-page px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          Catalog acquisitions are restricted to librarians and administrators.
        </Alert>
      </div>
    );
  }

  const books = booksRes?.data ?? [];

  return (
    <StaffShell>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">
            Acquisitions
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Add catalog titles, register barcoded copies, and archive retired holdings.
          </p>
        </div>
        <Button onClick={() => setShowAddBook((p) => !p)}>
          <Plus className="h-4 w-4" weight="bold" aria-hidden="true" />
          {showAddBook ? 'Close form' : 'Add new title'}
        </Button>
      </div>

      <div className="mt-6 space-y-6">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {archiveTarget && (
          <ConfirmBar
            tone="error"
            title={`Archive "${archiveTarget.title}"`}
            description="This hides the title from public catalog search while preserving loan history."
            confirmLabel="Archive title"
            isLoading={busy}
            onConfirm={handleArchiveConfirm}
            onCancel={() => setArchiveTarget(null)}
          />
        )}

        {showAddBook && (
          <form
            onSubmit={handleCreateBook}
            className="grid grid-cols-1 gap-4 rounded-md border border-line bg-surface p-6 md:grid-cols-2"
          >
            <h2 className="font-display text-xl font-bold text-ink md:col-span-2">
              New catalog title
            </h2>
            <Input label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
            <Input
              label="ISBN"
              required
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              placeholder="9780123456789"
            />
            <Input
              label="Authors (separated by commas)"
              required
              value={authorsStr}
              onChange={(e) => setAuthorsStr(e.target.value)}
              placeholder="Martin Kleppmann"
            />
            <div>
              <label htmlFor="acq-cat" className="block text-sm font-semibold text-ink">
                Category
              </label>
              <select
                id="acq-cat"
                value={categoryId || meta?.categories[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1.5 min-h-[44px] w-full rounded-md border border-line-strong bg-bg px-3 text-sm text-ink"
              >
                {(meta?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentName ? `${c.parentName} / ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Publisher"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
              <Input
                label="Language"
                required
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="acq-desc" className="block text-sm font-semibold text-ink">
                Description
              </label>
              <textarea
                id="acq-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-line-strong bg-bg p-3 text-sm text-ink"
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" isLoading={busy}>
                Save title
              </Button>
            </div>
          </form>
        )}

        {copyBookTarget && (
          <form
            onSubmit={handleAddCopy}
            className="grid grid-cols-1 gap-4 rounded-md border border-line-strong bg-surface p-5 md:grid-cols-4"
          >
            <h2 className="font-display text-lg font-bold text-ink md:col-span-4">
              Add physical copy for {copyBookTarget.title}
            </h2>
            <Input
              label="Barcode"
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="AOML-009901"
            />
            <Input
              label="Shelf location"
              required
              value={shelfLocation}
              onChange={(e) => setShelfLocation(e.target.value)}
              placeholder="QA76.9 c.4"
            />
            <Input
              label="Condition"
              value={condition}
              onChange={(e) => setCondition(e.target.value)}
            />
            <div className="flex flex-wrap items-end gap-2">
              <Button type="submit" isLoading={busy}>
                Add copy
              </Button>
              <Button variant="outline" type="button" onClick={() => setCopyBookTarget(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        <div className="max-w-md">
          <Input
            label="Filter holdings"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Title, author or ISBN"
          />
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : isError ? (
          <Alert tone="error">Could not load holdings.</Alert>
        ) : books.length === 0 ? (
          <p className="border-y border-line py-8 text-sm text-ink-muted">No matching holdings.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table w-full border-collapse text-left text-sm">
              <thead>
                <tr className="font-semibold text-ink-muted">
                  <th className="py-3 pr-4">Title and authors</th>
                  <th className="py-3 pr-4">ISBN</th>
                  <th className="py-3 pr-4">Copies</th>
                  <th className="py-3 pr-4">State</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr key={book.id} className="hover:bg-surface">
                    <td className="py-3.5 pr-4">
                      <Link
                        href={`/books/${book.id}`}
                        className="font-display text-base font-bold text-ink hover:underline"
                      >
                        {book.title}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {book.authors.map((a) => a.name).join(', ')} · {book.category.name}
                      </p>
                    </td>
                    <td className="py-3.5 pr-4 text-ink-muted num-tabular">{book.isbn}</td>
                    <td className="py-3.5 pr-4 font-semibold text-ink num-tabular">
                      {book.availableCopies} / {book.totalCopies}
                    </td>
                    <td className="py-3.5 pr-4">
                      <StatusChip
                        tone={book.archived ? 'neutral' : 'available'}
                        label={book.archived ? 'Archived' : 'Active'}
                      />
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setArchiveTarget(null);
                            setCopyBookTarget(book);
                          }}
                        >
                          <Copy className="h-4 w-4" weight="regular" aria-hidden="true" />
                          Add copy
                        </Button>
                        {!book.archived && (
                          <button
                            type="button"
                            onClick={() => {
                              setCopyBookTarget(null);
                              setArchiveTarget(book);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold text-danger hover:bg-danger-bg"
                          >
                            <Archive className="h-4 w-4" weight="regular" aria-hidden="true" />
                            Archive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </StaffShell>
  );
}
