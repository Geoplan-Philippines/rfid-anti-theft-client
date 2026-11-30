import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';

import { normalizeEpc } from '../../../tag-registry/models/tag-registry.model';
import {
  IGNORED_PREFIX_HEX_ERROR,
  IGNORED_PREFIX_MAX_LENGTH,
  IGNORED_PREFIX_NOTE_MAX_LENGTH,
  IgnoredPrefix,
  SaveIgnoredPrefixInput,
} from '../../models/ignored-prefix.model';

const NORMALIZED_HEX = /^[0-9A-F]+$/;

/** Checks the prefix as it will be stored, so typed spaces and lower case are fine. */
function prefixValidator(control: AbstractControl<string>): ValidationErrors | null {
  const normalized = normalizeEpc(control.value);
  if (!normalized) {
    return { required: true };
  }
  if (!NORMALIZED_HEX.test(normalized)) {
    return { hex: true };
  }
  return normalized.length > IGNORED_PREFIX_MAX_LENGTH ? { maxlength: true } : null;
}

/** Add or edit an ignored prefix. The parent owns saving; this dialog owns the form. */
@Component({
  selector: 'app-ignored-prefix-form-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, DialogModule, ButtonModule, InputTextModule, MessageModule],
  templateUrl: './ignored-prefix-form-dialog.html',
})
export class IgnoredPrefixFormDialog {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly open = input.required<boolean>();
  /** The prefix being edited, or null to add one. */
  readonly item = input<IgnoredPrefix | null>(null);
  readonly submitting = input(false);
  readonly serverError = input<string | null>(null);

  readonly save = output<SaveIgnoredPrefixInput>();
  readonly cancelled = output<void>();

  protected readonly prefixMaxLength = IGNORED_PREFIX_MAX_LENGTH;
  protected readonly noteMaxLength = IGNORED_PREFIX_NOTE_MAX_LENGTH;

  protected readonly form = this.fb.group({
    prefix: this.fb.control('', { validators: [prefixValidator] }),
    note: this.fb.control('', { validators: [Validators.maxLength(IGNORED_PREFIX_NOTE_MAX_LENGTH)] }),
  });

  private readonly submitted = signal(false);
  private readonly prefixValue = toSignal(this.form.controls.prefix.valueChanges, { initialValue: '' });

  /** What will be stored, shown only while it differs from what was typed. */
  protected readonly storedAs = computed(() => {
    const typed = this.prefixValue();
    const normalized = normalizeEpc(typed);
    return normalized !== typed && NORMALIZED_HEX.test(normalized) ? normalized : '';
  });
  protected readonly isEdit = computed(() => this.item() !== null);
  protected readonly title = computed(() => (this.isEdit() ? 'Edit prefix' : 'Add prefix'));
  protected readonly submitLabel = computed(() => (this.isEdit() ? 'Save changes' : 'Add prefix'));

  constructor() {
    // Reset the form to the target each time the dialog opens.
    effect(() => {
      if (this.open()) {
        const item = this.item();
        untracked(() => {
          this.submitted.set(false);
          this.form.reset({ prefix: item?.prefix ?? '', note: item?.note ?? '' });
        });
      }
    });
  }

  protected fieldInvalid(name: 'prefix' | 'note'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  protected prefixError(): string {
    const errors = this.form.controls.prefix.errors;
    if (errors?.['hex']) {
      return IGNORED_PREFIX_HEX_ERROR;
    }
    if (errors?.['maxlength']) {
      return `Prefix must be ${IGNORED_PREFIX_MAX_LENGTH} characters or fewer.`;
    }
    return 'Prefix is required.';
  }

  protected submit(): void {
    if (this.submitting()) {
      return;
    }
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.save.emit({ prefix: normalizeEpc(value.prefix), note: value.note.trim() || null });
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  protected onVisibleChange(visible: boolean): void {
    if (!visible) {
      this.cancelled.emit();
    }
  }
}
