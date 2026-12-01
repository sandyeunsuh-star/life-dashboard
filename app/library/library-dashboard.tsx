"use client";

import {
  BookOpen,
  Bookmark,
  Check,
  FileText,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

import { LibraryBookModal } from "@/app/library/library-book-modal";
import { createBrowserClientInstance } from "@/lib/supabase/client";
import { formatSupabaseError } from "@/lib/supabase/errors";
import {
  deleteLibraryBook,
  saveLibraryBook,
} from "@/lib/supabase/queries/library";
import type {
  LibraryBook,
  LibrarySnapshot,
  LibraryBookStatus,
} from "@/lib/supabase/types/library";
import { todayLocalDateIso } from "@/lib/tidy/backdate-dates";
import { revalidateAfterTidyPoints } from "@/lib/tidy/revalidate-after-points";

type ShelfTab = "tbr" | "read";

function coverAlt(book: LibraryBook) {
  return book.author ? `${book.title} by ${book.author}` : book.title;
}

function Cover({ book, className = "" }: { book: LibraryBook; className?: string }) {
  return (
    <div
      className={`relative aspect-[2/3] shrink-0 overflow-hidden rounded-r-md border-l-4 border-stone-800/20 bg-gradient-to-br from-amber-100 to-stone-200 shadow-md ${className}`}
    >
      {book.cover_url ? (
        <img
          src={book.cover_url}
          alt={coverAlt(book)}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-2 p-2 text-center text-stone-500">
          <BookOpen className="size-6" aria-hidden />
          <span className="line-clamp-4 font-serif text-xs leading-tight">
            {book.title}
          </span>
        </div>
      )}
    </div>
  );
}

function finishedLabel(book: LibraryBook) {
  if (book.finished_date) {
    const dateForFormat =
      book.finished_date.length === 7
        ? `${book.finished_date}-01T12:00:00`
        : `${book.finished_date}T12:00:00`;
    const parsedDate = new Date(dateForFormat);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      });
    }
  }
  return book.finished_year ? String(book.finished_year) : "Year not set";
}

function BookActions({
  book,
  onEdit,
  onDeleteClick,
  busy,
}: {
  book: LibraryBook;
  onEdit: () => void;
  onDeleteClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  busy: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onEdit}
        className="rounded-full p-2 text-stone-500 transition hover:bg-white hover:text-stone-900"
        aria-label={`Edit ${book.title}`}
      >
        <Pencil className="size-3.5" aria-hidden />
      </button>
      <button
        type="button"
        onClick={onDeleteClick}
        disabled={busy}
        className="rounded-full p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
        aria-label={`Delete ${book.title}`}
      >
        <Trash2 className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

function BookcaseItem({
  book,
  onEdit,
  onDeleteClick,
  busy,
}: {
  book: LibraryBook;
  onEdit: () => void;
  onDeleteClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  busy: boolean;
}) {
  return (
    <article className="min-w-0 border-b-[8px] border-amber-900/20 pb-3">
      <div className="group relative mx-auto w-full max-w-[150px]">
        <Cover book={book} className="w-full" />
        <div className="absolute right-1 top-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
          <BookActions
            book={book}
            onEdit={onEdit}
            onDeleteClick={onDeleteClick}
            busy={busy}
          />
        </div>
      </div>
      <h3 className="mt-3 line-clamp-2 text-sm font-medium leading-snug text-stone-900">
        {book.title}
      </h3>
      {book.author ? (
        <p className="mt-1 truncate text-xs text-stone-500">{book.author}</p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="rounded-full bg-white/80 px-2 py-1 text-[10px] font-medium text-stone-500">
          {finishedLabel(book)}
        </span>
        {book.rating ? (
          <span
            className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-1 text-[10px] font-medium text-amber-800"
            aria-label={`${book.rating} out of 5 stars`}
          >
            <Star className="size-3 fill-amber-500 text-amber-500" aria-hidden />
            {book.rating}
          </span>
        ) : null}
        {book.notes?.trim() ? (
          <span
            title="Has reading notes"
            className="inline-flex items-center text-stone-400"
          >
            <FileText className="size-3.5" aria-label="Has reading notes" />
          </span>
        ) : null}
      </div>
    </article>
  );
}

export function LibraryDashboard({ initial }: { initial: LibrarySnapshot }) {
  const supabase = createBrowserClientInstance();
  const [books, setBooks] = useState(initial.books);
  const [activeTab, setActiveTab] = useState<ShelfTab>("tbr");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalBook, setModalBook] = useState<LibraryBook | null>(null);
  const [modalInitialStatus, setModalInitialStatus] =
    useState<LibraryBookStatus>("tbr");
  const [modalInitialFinishedYear, setModalInitialFinishedYear] = useState<
    number | null
  >(null);
  const [busyBookId, setBusyBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [toast, setToast] = useState("");

  const readingBooks = useMemo(
    () => books.filter((book) => book.status === "reading"),
    [books],
  );
  const tbrBooks = useMemo(
    () =>
      books
        .filter((book) => book.status === "tbr")
        .sort((a, b) => a.title.localeCompare(b.title)),
    [books],
  );
  const readGroups = useMemo(() => {
    const groups = new Map<number | null, LibraryBook[]>();
    for (const book of books.filter((item) => item.status === "read")) {
      const year =
        book.finished_year ??
        (book.finished_date ? Number(book.finished_date.slice(0, 4)) : null);
      groups.set(year, [...(groups.get(year) ?? []), book]);
    }
    return [...groups.entries()].sort((a, b) => {
      if (a[0] === null) return 1;
      if (b[0] === null) return -1;
      return b[0] - a[0];
    });
  }, [books]);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3800);
  }

  function replaceBook(updated: LibraryBook) {
    setBooks((current) => {
      const exists = current.some((book) => book.id === updated.id);
      return exists
        ? current.map((book) => (book.id === updated.id ? updated : book))
        : [updated, ...current];
    });
  }

  function openCreate(
    status: LibraryBookStatus = "tbr",
    finishedYear: number | null = null,
  ) {
    setModalBook(null);
    setModalInitialStatus(status);
    setModalInitialFinishedYear(finishedYear);
    setModalOpen(true);
    setErrorMessage("");
  }

  function openPastRead(year?: number | null) {
    const currentYear = Number(todayLocalDateIso().slice(0, 4));
    setActiveTab("read");
    openCreate("read", year ?? currentYear);
  }

  function openEdit(book: LibraryBook) {
    setModalBook(book);
    setModalOpen(true);
    setErrorMessage("");
  }

  function closeModal() {
    setModalOpen(false);
    setModalBook(null);
  }

  async function saveBookStatus(
    book: LibraryBook,
    status: LibraryBookStatus,
  ) {
    setBusyBookId(book.id);
    setErrorMessage("");
    const today = todayLocalDateIso();
    const result = await saveLibraryBook(supabase, {
      id: book.id,
      title: book.title,
      author: book.author ?? "",
      status,
      cover_url: book.cover_url,
      reward_points: book.reward_points,
      finished_year:
        status === "read" ? Number(today.slice(0, 4)) : null,
      finished_date: status === "read" ? today : null,
      rating: book.rating,
      notes: book.notes ?? "",
    });
    setBusyBookId(null);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }

    replaceBook(result.data.book);
    if (result.data.pointsChanged) {
      void revalidateAfterTidyPoints();
      showToast(`+${book.reward_points} Tidy Guild points · ${book.title}`);
    } else {
      showToast(status === "read" ? "Book marked finished." : "Happy reading.");
    }
  }

  async function removeBook(book: LibraryBook) {
    if (!window.confirm(`Remove "${book.title}" from The Library?`)) return;
    setBusyBookId(book.id);
    setErrorMessage("");
    const result = await deleteLibraryBook(supabase, book.id);
    setBusyBookId(null);
    if (result.error || !result.data) {
      setErrorMessage(formatSupabaseError(result.error));
      return;
    }
    setBooks((current) => current.filter((item) => item.id !== book.id));
    if (result.data.pointsChanged) void revalidateAfterTidyPoints();
    showToast("Book removed from your shelves.");
  }

  function deleteClick(book: LibraryBook) {
    return (event: React.MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      void removeBook(book);
    };
  }

  function handleSaved(
    book: LibraryBook,
    pointsChanged: boolean,
    keepOpen = false,
  ) {
    replaceBook(book);
    if (!keepOpen) closeModal();
    setErrorMessage("");
    if (pointsChanged) {
      void revalidateAfterTidyPoints();
      showToast(
        book.status === "read"
          ? `+${book.reward_points} Tidy Guild points · ${book.title}`
          : `Tidy Guild points reversed · ${book.title}`,
      );
    } else {
      showToast("Book saved to your shelves.");
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F5F2] px-4 py-8 text-stone-900 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-stone-500">
              A personal reading room
            </p>
            <h1 className="mt-2 font-serif text-4xl font-medium tracking-tight sm:text-5xl">
              The Library
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone-600">
              A home for the books you&apos;re reading, saving, and carrying with
              you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 shadow-sm transition hover:bg-stone-50"
          >
            <Plus className="size-4" aria-hidden />
            Add Book to TBR
          </button>
        </header>

        {errorMessage ? (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMessage}
          </div>
        ) : null}

        <section aria-labelledby="currently-reading-heading" className="mb-10">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-amber-900/60">
                On the nightstand
              </p>
              <h2
                id="currently-reading-heading"
                className="mt-1 font-serif text-2xl font-medium"
              >
                Currently Reading
              </h2>
            </div>
            <span className="rounded-full border border-stone-200 bg-white/80 px-3 py-1 text-xs text-stone-500">
              {readingBooks.length} {readingBooks.length === 1 ? "book" : "books"}
            </span>
          </div>
          <div className="rounded-t-2xl border-x border-t border-stone-200/80 bg-gradient-to-b from-[#FCFBF9] to-stone-100/80 p-4 shadow-sm sm:p-6">
            {readingBooks.length ? (
              <div className="grid gap-5 sm:grid-cols-2">
                {readingBooks.map((book) => (
                  <article
                    key={book.id}
                    className="flex gap-4 border-b-[8px] border-amber-900/20 pb-3 sm:gap-5"
                  >
                    <Cover book={book} className="w-24 sm:w-28" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-serif text-xl leading-snug">
                            {book.title}
                          </h3>
                          {book.author ? (
                            <p className="mt-1 text-sm text-stone-500">
                              {book.author}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(book)}
                            aria-label={`Edit ${book.title}`}
                            className="rounded-full p-2 text-stone-500 hover:bg-white hover:text-stone-900"
                          >
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            disabled={busyBookId === book.id}
                            onClick={deleteClick(book)}
                            aria-label={`Delete ${book.title}`}
                            className="rounded-full p-2 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      </div>
                      {book.notes ? (
                        <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-stone-600">
                          {book.notes}
                        </p>
                      ) : (
                        <p className="mt-3 text-xs italic text-stone-400">
                          Add a note about what&apos;s staying with you.
                        </p>
                      )}
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                        <span className="rounded-full border border-stone-200 bg-white px-2.5 py-1 text-[10px] font-medium text-stone-600">
                          +{book.reward_points} pts
                          {book.points_awarded ? " · awarded" : ""}
                        </span>
                        <button
                          type="button"
                          disabled={busyBookId === book.id}
                          onClick={() => void saveBookStatus(book, "read")}
                          className="inline-flex items-center gap-1.5 rounded-full bg-stone-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
                        >
                          <Check className="size-3.5" aria-hidden />
                          Mark Finished
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="flex min-h-32 flex-col items-center justify-center text-center">
                <BookOpen className="size-6 text-stone-400" aria-hidden />
                <p className="mt-2 font-serif text-lg text-stone-700">
                  Your nightstand is waiting.
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  Start a book from your TBR shelf whenever you&apos;re ready.
                </p>
              </div>
            )}
          </div>
          <div className="h-2 rounded-b-sm border-x border-b border-amber-950/10 bg-gradient-to-b from-amber-900/10 to-amber-950/20 shadow-sm" />
        </section>

        <div className="mb-5 flex items-center justify-between gap-3 border-b border-stone-200/90">
          <div className="flex items-center gap-1" role="tablist" aria-label="Book shelves">
            {[
              { id: "tbr" as const, label: "TBR (To Be Read)", count: tbrBooks.length },
              {
                id: "read" as const,
                label: "Read",
                count: books.filter((book) => book.status === "read").length,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition ${
                  activeTab === tab.id
                    ? "border-amber-900 text-stone-900"
                    : "border-transparent text-stone-500 hover:text-stone-800"
                }`}
              >
                {tab.label}
                <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-stone-500">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
          {activeTab === "read" ? (
            <button
              type="button"
              onClick={() => openPastRead()}
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
            >
              <Plus className="size-3.5" aria-hidden />
              Log Past Read
            </button>
          ) : activeTab === "tbr" ? (
            <button
              type="button"
              onClick={() => openCreate()}
              className="hidden items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-stone-900 sm:inline-flex"
            >
              <Plus className="size-3.5" aria-hidden />
              Add Book to TBR
            </button>
          ) : null}
        </div>

        {activeTab === "tbr" ? (
          <section role="tabpanel" aria-label="To be read">
            {tbrBooks.length ? (
              <div className="rounded-t-2xl border-x border-t border-stone-200/80 bg-gradient-to-b from-[#FCFBF9] to-stone-100/80 p-4 sm:p-6">
                <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-6">
                  {tbrBooks.map((book) => (
                    <article
                      key={book.id}
                      className="flex min-w-0 flex-col border-b-[8px] border-amber-900/20 pb-3"
                    >
                      <div className="group relative mx-auto w-full max-w-[150px]">
                        <Cover book={book} className="w-full" />
                        <div className="absolute right-1 top-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100">
                          <BookActions
                            book={book}
                            onEdit={() => openEdit(book)}
                            onDeleteClick={deleteClick(book)}
                            busy={busyBookId === book.id}
                          />
                        </div>
                      </div>
                      <h3 className="mt-3 line-clamp-2 text-sm font-medium leading-snug">
                        {book.title}
                      </h3>
                      {book.author ? (
                        <p className="mt-1 truncate text-xs text-stone-500">
                          {book.author}
                        </p>
                      ) : null}
                      {book.notes ? (
                        <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-stone-500">
                          {book.notes}
                        </p>
                      ) : (
                        <p className="mt-2 text-[11px] italic text-stone-400">
                          Why I want to read this
                        </p>
                      )}
                      <button
                        type="button"
                        disabled={busyBookId === book.id}
                        onClick={() => void saveBookStatus(book, "reading")}
                        className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-stone-300 bg-white/80 px-2 py-2 text-xs font-medium text-stone-700 transition hover:bg-white disabled:opacity-50"
                      >
                        <Bookmark className="size-3.5" aria-hidden />
                        Start Reading
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FCFBF9] px-6 py-12 text-center">
                <Bookmark className="mx-auto size-6 text-stone-400" aria-hidden />
                <h2 className="mt-3 font-serif text-xl">A shelf for later.</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Add a book you&apos;re looking forward to.
                </p>
                <button
                  type="button"
                  onClick={() => openCreate()}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
                >
                  <Plus className="size-4" aria-hidden />
                  Add Book to TBR
                </button>
              </div>
            )}
            {tbrBooks.length ? (
              <div className="h-2 rounded-b-sm border-x border-b border-amber-950/10 bg-gradient-to-b from-amber-900/10 to-amber-950/20 shadow-sm" />
            ) : null}
          </section>
        ) : (
          <section role="tabpanel" aria-label="Read books" className="space-y-10">
            {readGroups.length ? (
              readGroups.map(([year, yearBooks]) => (
                <section key={year ?? "unknown"}>
                  <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <h2 className="font-serif text-2xl font-medium">
                        {year ?? "Undated"}
                      </h2>
                      <span className="rounded-full border border-stone-200 bg-white/80 px-2.5 py-1 text-xs text-stone-500">
                        {yearBooks.length}{" "}
                        {yearBooks.length === 1 ? "book" : "books"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openPastRead(year)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50"
                    >
                      <Plus className="size-3.5" aria-hidden />
                      Log Past Read
                    </button>
                  </header>
                  <div className="rounded-t-2xl border-x border-t border-stone-200/80 bg-gradient-to-b from-[#FCFBF9] to-stone-100/80 p-4 sm:p-6">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-4 sm:gap-x-5 md:grid-cols-6">
                      {yearBooks.map((book) => (
                        <BookcaseItem
                          key={book.id}
                          book={book}
                          onEdit={() => openEdit(book)}
                          onDeleteClick={deleteClick(book)}
                          busy={busyBookId === book.id}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="h-2 rounded-b-sm border-x border-b border-amber-950/10 bg-gradient-to-b from-amber-900/10 to-amber-950/20 shadow-sm" />
                </section>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-stone-300 bg-[#FCFBF9] px-6 py-12 text-center">
                <BookOpen className="mx-auto size-6 text-stone-400" aria-hidden />
                <h2 className="mt-3 font-serif text-xl">Your read shelf begins here.</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Finished books will gather here by year.
                </p>
              </div>
            )}
          </section>
        )}
      </div>

      {toast ? (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-stone-200 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 shadow-lg"
        >
          {toast}
        </div>
      ) : null}

      {modalOpen ? (
        <LibraryBookModal
          book={modalBook}
          initialStatus={modalInitialStatus}
          initialFinishedYear={modalInitialFinishedYear}
          onClose={closeModal}
          onSaved={handleSaved}
        />
      ) : null}

    </main>
  );
}
