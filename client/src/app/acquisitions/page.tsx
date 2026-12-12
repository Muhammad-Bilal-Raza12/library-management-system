'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Archive, CopyPlus } from 'lucide-react';
import { useAuth } from '@/components/providers';
import { apiRequest, ApiClientError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Alert } from '@/components/ui/Alert';
import { StatusChip } from '@/components/ui/StatusChip';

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

  const handleArchive = async (book: BookRow) => {
    if (
      !window.confirm(
        `Archive "${book.title}"? It will be hidden from public catalog search while preserving loan history.`,
      )
    ) {
      return;
    }
    setFeedback(null);
    try {
      await apiRequest(`/books/${book.id}`, { method: 'DELETE' });
      setFeedback({ tone: 'success', text: `Archived "${book.title}".` });
      queryClient.invalidateQueries({ queryKey: ['acquisitions'] });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not archive title.',
      });
    }
  };

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <p className="text-sm text-ink-muted">Loading Acquisitions...</p>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 md:px-8">
        <Alert tone="error" title="Staff access required">
          Catalog acquisitions are restricted to librarians and administrators.
        </Alert>
      </div>
    );
  }

  const books = booksRes?.data ?? [];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border-subtle pb-5">
        <div>
          <h1 className="font-serif text-xl font-semibold text-ink-primary">
            Acquisitions &amp; Holdings
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Catalog new titles, register barcoded physical copies, and archive retired holdings.
          </p>
        </div>
        <Button onClick={() => setShowAddBook((p) => !p)}>
          <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {showAddBook ? 'Close form' : 'Add new title'}
        </Button>
      </div>

      <div className="mt-6 space-y-6">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        {showAddBook && (
          <form
            onSubmit={handleCreateBook}
            className="grid grid-cols-1 gap-4 rounded-md border border-border-default bg-bg-surface p-6 md:grid-cols-2"
          >
            <h2 className="font-serif text-lg font-semibold text-ink-primary md:col-span-2">
              New Catalog Title
            </h2>
            <Input
              label="Title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label="ISBN"
              required
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              placeholder="9780123456789"
            />
            <Input
              label="Authors (comma-separated)"
              required
              value={authorsStr}
              onChange={(e) => setAuthorsStr(e.target.value)}
              placeholder="Martin Kleppmann"
            />
            <div>
              <label htmlFor="acq-cat" className="block text-sm font-medium text-ink-primary">
                Category
              </label>
              <select
                id="acq-cat"
                value={categoryId || meta?.categories[0]?.id || ''}
                onChange={(e) => setCategoryId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-md border border-border-default bg-bg-surface px-3 text-sm text-ink-primary"
              >
                {(meta?.categories ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.parentName ? `${c.parentName} — ${c.name}` : c.name}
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
              <label htmlFor="acq-desc" className="block text-sm font-medium text-ink-primary">
                Description
              </label>
              <textarea
                id="acq-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 w-full rounded-md border border-border-default bg-bg-surface p-3 text-sm text-ink-primary"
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
            className="grid grid-cols-1 gap-4 rounded-md border border-border-strong bg-bg-surface p-5 shadow-raised md:grid-cols-4"
          >
            <h2 className="font-serif text-lg font-semibold text-ink-primary md:col-span-4">
              Add Physical Copy — {copyBookTarget.title}
            </h2>
            <Input
              label="Barcode"
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="AOML-009901"
            />
            <Input
              label="Shelf Location"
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
            <div className="flex items-end gap-2">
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
            placeholder="Search by title, author, or ISBN"
          />
        </div>

        {isLoading ? (
          <p className="text-sm text-ink-muted">Loading holdings...</p>
        ) : isError ? (
          <Alert tone="error">Could not load holdings.</Alert>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border-subtle bg-bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-subtle text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  <th className="px-4 py-3">Title &amp; Authors</th>
                  <th className="px-4 py-3">ISBN</th>
                  <th className="px-4 py-3">Copies</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {books.map((book) => (
                  <tr key={book.id}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/books/${book.id}`}
                        className="font-serif text-base font-semibold text-ink-primary hover:underline"
                      >
                        {book.title}
                      </Link>
                      <p className="text-xs text-ink-muted">
                        {book.authors.map((a) => a.name).join(', ')} · {book.category.name}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-secondary">{book.isbn}</td>
                    <td className="px-4 py-3 font-mono text-xs text-ink-primary">
                      {book.availableCopies} / {book.totalCopies} avail
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip
                        tone={book.archived ? 'neutral' : 'available'}
                        label={book.archived ? 'Archived' : 'Active'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCopyBookTarget(book)}
                        >
                          <CopyPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Add copy
                        </Button>
                        {!book.archived && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleArchive(book)}
                          >
                            <Archive className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
