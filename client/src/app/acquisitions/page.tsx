'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, Books, Copy, Plus } from '@phosphor-icons/react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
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

  // New book form state
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [authorsStr, setAuthorsStr] = useState('');
  const [publisher, setPublisher] = useState('');
  const [year, setYear] = useState('2024');
  const [language, setLanguage] = useState('English');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  // Add copy form state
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
    <div className="mx-auto max-w-page px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <h1 className="heading-3 text-txt-primary">Acquisitions &amp; Holdings</h1>
          <p className="mt-1 body-6 text-txt-secondary">
            Catalog new titles, register barcoded physical copies, and archive retired holdings.
          </p>
        </div>
        <Button onClick={() => setShowAddBook((p) => !p)}>
          <Plus className="h-4 w-4" weight="regular" aria-hidden="true" />
          {showAddBook ? 'Close form' : 'Add new title'}
        </Button>
      </div>

      <div className="divider-h" />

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
            className="surface-card grid grid-cols-1 gap-4 p-6 md:grid-cols-2"
          >
            <h2 className="heading-6 text-txt-primary md:col-span-2">New catalog title</h2>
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
              <label htmlFor="acq-cat" className="block body-5 text-txt-primary">
                Category
              </label>
              <select
                id="acq-cat"
                value={categoryId || meta?.categories[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-line-secondary bg-surface-primary px-3 body-6 text-txt-primary hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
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
              <label htmlFor="acq-desc" className="block body-5 text-txt-primary">
                Description
              </label>
              <textarea
                id="acq-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-lg border border-line-secondary bg-surface-primary p-3 body-6 text-txt-primary hover:border-line-tertiary focus-visible:border-line-action-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" isLoading={busy}>
                Save title to catalog
              </Button>
            </div>
          </form>
        )}

        {copyBookTarget && (
          <form
            onSubmit={handleAddCopy}
            className="surface-card grid grid-cols-1 gap-4 p-6 shadow-raised md:grid-cols-4"
          >
            <h2 className="heading-6 text-txt-primary md:col-span-4">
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
              <Button variant="tertiary" type="button" onClick={() => setCopyBookTarget(null)}>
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
            placeholder="Search by title, author, or ISBN"
          />
        </div>

        {isLoading ? (
          <TableSkeleton rows={6} columns={5} />
        ) : isError ? (
          <Alert tone="error">Could not load holdings.</Alert>
        ) : books.length === 0 ? (
          <div className="surface-card flex flex-col items-start gap-3 p-8">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-surface-secondary text-ico-subtle">
              <Books className="h-5 w-5" weight="regular" aria-hidden="true" />
            </span>
            <p className="title-3 text-txt-primary">No matching holdings</p>
            <p className="body-6 text-txt-secondary">
              Clear your search filter or add a new title to the catalog.
            </p>
          </div>
        ) : (
          <div className="surface-card overflow-x-auto">
            <table className="data-table w-full border-collapse text-left body-6">
              <thead>
                <tr className="bg-surface-secondary caption-3 uppercase text-txt-tertiary">
                  <th className="px-4 py-3">Title and authors</th>
                  <th className="px-4 py-3">ISBN</th>
                  <th className="px-4 py-3">Copies</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {books.map((book) => (
                  <tr
                    key={book.id}
                    className="transition-colors duration-300 ease-curve hover:bg-surface-primary-hover"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/books/${book.id}`}
                        className="title-3 text-txt-primary hover:text-txt-info hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-focus"
                      >
                        {book.title}
                      </Link>
                      <p className="caption-5 text-txt-tertiary">
                        {book.authors.map((a) => a.name).join(', ')} · {book.category.name}
                      </p>
                    </td>
                    <td className="px-4 py-3 data-mono caption-5 text-txt-secondary">{book.isbn}</td>
                    <td className="px-4 py-3 data-mono caption-5 text-txt-primary">
                      {book.availableCopies} / {book.totalCopies} avail
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip
                        tone={book.archived ? 'neutral' : 'available'}
                        label={book.archived ? 'Archived' : 'Active'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <Button
                          variant="tertiary"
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
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setCopyBookTarget(null);
                              setArchiveTarget(book);
                            }}
                          >
                            <Archive className="h-4 w-4" weight="regular" aria-hidden="true" />
                            Archive
                          </Button>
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
    </div>
  );
}
