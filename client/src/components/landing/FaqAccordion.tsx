'use client';

import React, { useState } from 'react';
import { CaretDown } from '@phosphor-icons/react';

const FAQS = [
  {
    q: 'How do I get a library card?',
    a: 'Select "Get a library card" to create your member account online. Your library card number is issued right away and remains valid for one year.',
  },
  {
    q: 'How long can I keep borrowed books?',
    a: 'Standard loans run for 14 days. You may hold up to 5 active items at one time.',
  },
  {
    q: 'Can I renew a book online?',
    a: 'Yes. Each borrowed item can be renewed up to 2 times from your My loans page as long as nobody else has placed a hold on it.',
  },
  {
    q: 'How do reservations and holds work?',
    a: 'When all copies of a title are checked out, place a hold from the book details page. Once a copy returns and is ready, we hold it at the circulation desk for 3 days.',
  },
  {
    q: 'What are the overdue fine rules?',
    a: 'Overdue items accrue $1.00 per day. Borrowing pauses while your unpaid balance exceeds $10.00 and resumes once settled at the circulation desk.',
  },
  {
    q: 'When is the reading room open?',
    a: 'Main Branch Reading Room and Stacks is open Monday to Saturday from 08:30 to 20:00. We are closed on Sundays and listed public holidays.',
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      aria-label="Common questions"
      className="relative w-full bg-bg py-20 sm:py-28"
    >
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-sm font-semibold text-primary">Good to know</p>
          <h2 className="mt-1 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl lg:text-5xl">
            Common questions
          </h2>
        </div>

        <div className="mt-12 divide-y divide-line border-y border-line">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-trigger-${idx}`;
            return (
              <div key={item.q}>
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="flex min-h-[64px] w-full items-center justify-between gap-4 py-5 text-left font-display text-lg font-bold text-ink transition-colors hover:text-primary sm:text-xl"
                  >
                    <span>{item.q}</span>
                    <CaretDown
                      className={`h-5 w-5 shrink-0 text-primary transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : 'rotate-0'
                      }`}
                      weight="bold"
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="pb-6 pr-8 text-base leading-relaxed text-ink-muted">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
