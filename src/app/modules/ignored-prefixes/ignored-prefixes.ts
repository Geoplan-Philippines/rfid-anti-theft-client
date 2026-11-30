import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, switchMap, tap } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { MessageService } from 'primeng/api';

import { PageLayout } from '../../shared/ui/page-layout/page-layout';
import { ListPageChange, ListPaginator } from '../../shared/ui/list-paginator/list-paginator';
import { EmptyState } from '../../shared/ui/empty-state/empty-state';
import { IgnoredPrefixFormDialog } from './components/ignored-prefix-form-dialog/ignored-prefix-form-dialog';
import { IgnoredPrefixesService } from './services/ignored-prefixes.service';
import { IGNORED_PREFIX_HEX_ERROR, IgnoredPrefix, SaveIgnoredPrefixInput } from './models/ignored-prefix.model';

const UNREACHABLE = 'Cannot reach the server. Check the API is running and CORS allows this origin.';

@Component({
  selector: 'app-ignored-prefixes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    IgnoredPrefixFormDialog,
    PageLayout,
    ListPaginator,
    EmptyState,
    ButtonModule,
    DialogModule,
    MessageModule,
    SkeletonModule,
    TableModule,
    TooltipModule,
  ],
  templateUrl: './ignored-prefixes.html',
})
export class IgnoredPrefixes implements OnInit {
  private readonly service = inject(IgnoredPrefixesService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<IgnoredPrefix[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly limit = signal(10);
  protected readonly loading = signal(true);
  protected readonly errorMsg = signal<string | null>(null);

  protected readonly dialogOpen = signal(false);
  protected readonly editingItem = signal<IgnoredPrefix | null>(null);
  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  /** The prefix awaiting delete confirmation; the confirm dialog is open while set. */
  protected readonly itemToDelete = signal<IgnoredPrefix | null>(null);

  protected readonly hasRows = computed(() => this.items().length > 0);
  protected readonly skeletons = computed(() => Array.from({ length: this.limit() }));

  private readonly reload$ = new Subject<void>();

  constructor() {
    this.reload$
      .pipe(
        tap(() => {
          this.loading.set(true);
          this.errorMsg.set(null);
        }),
        switchMap(() =>
          this.service.list({ page: this.page(), limit: this.limit() }).pipe(
            catchError((err: HttpErrorResponse) => {
              this.errorMsg.set(this.listError(err));
              this.loading.set(false);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((res) => {
        const data = Array.isArray(res?.data) ? res.data : [];
        this.items.set(data);
        this.total.set(res?.meta?.total ?? data.length);
        this.loading.set(false);
      });
  }

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.reload$.next();
  }

  protected onPage(event: ListPageChange): void {
    this.limit.set(event.pageSize);
    this.page.set(event.page);
    this.load();
  }

  protected openCreate(): void {
    this.editingItem.set(null);
    this.formError.set(null);
    this.dialogOpen.set(true);
  }

  protected openEdit(item: IgnoredPrefix): void {
    this.editingItem.set(item);
    this.formError.set(null);
    this.dialogOpen.set(true);
  }

  protected closeDialog(): void {
    this.dialogOpen.set(false);
    this.editingItem.set(null);
    this.formError.set(null);
  }

  protected onSave(input: SaveIgnoredPrefixInput): void {
    this.submitting.set(true);
    this.formError.set(null);
    const editingId = this.editingItem()?.id ?? null;
    const request$ = editingId ? this.service.update(editingId, input) : this.service.create(input);

    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.submitting.set(false);
        this.closeDialog();
        this.messages.add({
          severity: 'success',
          summary: editingId ? 'Prefix updated' : 'Prefix added',
          detail: saved.prefix,
          life: 3000,
        });
        // Sorted by prefix, so a new one can land on any page: stay on this one.
        this.load();
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.formError.set(this.saveError(err));
      },
    });
  }

  protected onDelete(item: IgnoredPrefix): void {
    this.itemToDelete.set(item);
  }

  protected cancelDelete(): void {
    this.itemToDelete.set(null);
  }

  protected confirmDelete(): void {
    const item = this.itemToDelete();
    this.itemToDelete.set(null);
    if (item) {
      this.performDelete(item);
    }
  }

  private performDelete(item: IgnoredPrefix): void {
    this.service
      .remove(item.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.messages.add({ severity: 'success', summary: 'Prefix deleted', detail: item.prefix, life: 3000 });
          if (this.items().length === 1 && this.page() > 1) {
            this.page.update((page) => page - 1);
          }
          this.load();
        },
        error: (err: unknown) =>
          this.messages.add({
            severity: 'error',
            summary: 'Delete failed',
            detail: this.requestError(err, 'delete'),
            life: 5000,
          }),
      });
  }

  private listError(err: HttpErrorResponse): string {
    if (err.status === 0) {
      return UNREACHABLE;
    }
    return `Could not load ignored prefixes (server returned ${err.status}). Please try again.`;
  }

  private saveError(err: unknown): string {
    if (err instanceof HttpErrorResponse && err.status === 409) {
      return 'This prefix is already in the list.';
    }
    if (err instanceof HttpErrorResponse && err.status === 400) {
      return serverMessage(err) || IGNORED_PREFIX_HEX_ERROR;
    }
    return this.requestError(err, 'save');
  }

  private requestError(err: unknown, action: 'save' | 'delete'): string {
    if (!(err instanceof HttpErrorResponse)) {
      return 'Something went wrong. Please try again.';
    }
    if (err.status === 0) {
      return UNREACHABLE;
    }
    if (err.status === 404) {
      return 'This prefix is no longer in the list. Reload the page.';
    }
    const message = serverMessage(err);
    return `Couldn't ${action} this prefix. The server returned ${err.status}${message ? `: ${message}` : '.'}`;
  }
}

/** Nest sends `message` as a string, or a list of strings for validation errors. */
function serverMessage(err: HttpErrorResponse): string {
  const body: unknown = err.error;
  if (!body || typeof body !== 'object' || !('message' in body)) {
    return '';
  }
  const message = body.message;
  if (Array.isArray(message)) {
    return message.filter((part): part is string => typeof part === 'string').join(' ');
  }
  return typeof message === 'string' ? message : '';
}
