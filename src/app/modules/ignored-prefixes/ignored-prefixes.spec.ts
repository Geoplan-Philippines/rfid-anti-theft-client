import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MessageService } from 'primeng/api';

import { environment } from '../../../environments/environment';
import { IgnoredPrefix } from './models/ignored-prefix.model';
import { IgnoredPrefixes } from './ignored-prefixes';

const PREFIXES_URL = `${environment.apiBaseUrl}/anti-theft/ignored-prefixes`;

const UNIQLO: IgnoredPrefix = {
  id: '11111111-1111-4111-8111-111111111111',
  prefix: 'E2801170',
  note: 'Uniqlo',
  createdAt: '2026-11-30T02:00:00.000Z',
  updatedAt: '2026-11-30T02:00:00.000Z',
};

const UNKNOWN: IgnoredPrefix = {
  id: '22222222-2222-4222-8222-222222222222',
  prefix: '3034F4',
  note: null,
  createdAt: '2026-11-30T02:05:00.000Z',
  updatedAt: '2026-11-30T02:05:00.000Z',
};

describe('IgnoredPrefixes', () => {
  let fixture: ComponentFixture<IgnoredPrefixes>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IgnoredPrefixes],
      providers: [provideHttpClient(), provideHttpClientTesting(), MessageService],
    }).compileComponents();

    fixture = TestBed.createComponent(IgnoredPrefixes);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('lists a row per prefix with its note, and says what the list does', async () => {
    const page = await renderPrefixes([UNKNOWN, UNIQLO]);
    const rows = page.querySelectorAll('tbody tr');
    const headers = Array.from(page.querySelectorAll('thead th'), (cell) => cell.textContent?.trim());

    expect(headers).toEqual(['Prefix', 'Note', 'Updated', 'Actions']);
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('3034F4');
    expect(rows[0].textContent).toContain('No note');
    expect(rows[1].textContent).toContain('E2801170');
    expect(rows[1].textContent).toContain('Uniqlo');
    expect(rows[1].querySelector('.font-mono')?.textContent).toBe('E2801170');
    expect(page.textContent).toContain('Showing 1 to 2 of 2 prefixes');
    expect(page.textContent).toContain(
      'Tags whose EPC starts with any of these prefixes are ignored by the gate: no alarm, no beep, no CCTV.',
    );
  });

  it('shows an empty state with a way to add the first prefix', async () => {
    const page = await renderPrefixes([]);

    expect(page.textContent).toContain('No ignored prefixes yet.');
    expect(page.querySelector('app-empty-state')?.textContent).toContain('Add prefix');
    expect(page.querySelector('p-table')).toBeNull();
  });

  it('creates a prefix with spaces stripped and letters uppercased, then reloads the list', async () => {
    await renderPrefixes([]);
    await openCreate();
    await typePrefix(' e280 1170 ');
    await typeInto('#ignored-prefix-note', '  Uniqlo ');
    await clickIn(dialog(), 'Add prefix');

    const req = http.expectOne({ method: 'POST', url: PREFIXES_URL });
    expect(req.request.body).toEqual({ prefix: 'E2801170', note: 'Uniqlo' });
    req.flush(UNIQLO);
    await settle();
    await flushList([UNIQLO]);

    expect(rowTexts()).toEqual([expect.stringContaining('E2801170')]);
  });

  it.each([
    ['', 'Prefix is required.'],
    ['   ', 'Prefix is required.'],
    ['E280ZZ', 'Use hexadecimal characters only (0-9, A-F).'],
    ['A'.repeat(25), 'Prefix must be 24 characters or fewer.'],
  ])('does not send the prefix "%s"', async (typed, message) => {
    await renderPrefixes([]);
    await openCreate();
    await typePrefix(typed);
    await clickIn(dialog(), 'Add prefix');

    expect(dialog().textContent).toContain(message);
    http.expectNone({ method: 'POST', url: PREFIXES_URL });
  });

  it('accepts 24 characters however they are spaced', async () => {
    await renderPrefixes([]);
    await openCreate();
    await typePrefix('e280 6894 0000 4012 abcd ef01');
    await clickIn(dialog(), 'Add prefix');

    const req = http.expectOne({ method: 'POST', url: PREFIXES_URL });
    expect(req.request.body).toEqual({ prefix: 'E280689400004012ABCDEF01', note: null });
    req.flush({ ...UNIQLO, prefix: 'E280689400004012ABCDEF01', note: null });
    await flushList([UNIQLO]);
  });

  it('keeps the dialog open and says so when the prefix is already in the list', async () => {
    await renderPrefixes([UNIQLO]);
    await openCreate();
    await typePrefix('E2801170');
    await clickIn(dialog(), 'Add prefix');
    http
      .expectOne({ method: 'POST', url: PREFIXES_URL })
      .flush(
        { statusCode: 409, message: 'Prefix "E2801170" is already on the ignore list.' },
        { status: 409, statusText: 'Conflict' },
      );
    await settle();

    expect(dialog().textContent).toContain('This prefix is already in the list.');
  });

  it.each([
    ['the server message', { message: 'Prefix must be text.' }, 'Prefix must be text.'],
    ['every validation message', { message: ['Prefix is required.', 'Note must be text.'] }, 'Prefix is required. Note must be text.'],
    ['the hex rule when there is no message', null, 'Use hexadecimal characters only (0-9, A-F).'],
  ])('on 400 shows %s in the dialog', async (_label, body, expected) => {
    await renderPrefixes([]);
    await openCreate();
    await typePrefix('E2801170');
    await clickIn(dialog(), 'Add prefix');
    http.expectOne({ method: 'POST', url: PREFIXES_URL }).flush(body, { status: 400, statusText: 'Bad Request' });
    await settle();

    expect(dialog().querySelector('p-message')?.textContent).toContain(expected);
  });

  it('edits a prefix from its row', async () => {
    const page = await renderPrefixes([UNIQLO]);
    await click(buttonLabelled(page, 'Edit E2801170'));
    expect(field('#ignored-prefix').value).toBe('E2801170');
    expect(field('#ignored-prefix-note').value).toBe('Uniqlo');

    await typePrefix('e2801171');
    await typeInto('#ignored-prefix-note', '');
    await clickIn(dialog(), 'Save changes');

    const req = http.expectOne({ method: 'PATCH', url: `${PREFIXES_URL}/${UNIQLO.id}` });
    expect(req.request.body).toEqual({ prefix: 'E2801171', note: null });
    req.flush({ ...UNIQLO, prefix: 'E2801171', note: null });
    await settle();
    await flushList([{ ...UNIQLO, prefix: 'E2801171', note: null }]);

    expect(rowTexts()).toEqual([expect.stringContaining('E2801171')]);
  });

  it('deletes only after a confirmation that names the prefix', async () => {
    const page = await renderPrefixes([UNIQLO, UNKNOWN]);
    await click(buttonLabelled(page, 'Delete E2801170'));

    expect(dialog().textContent).toContain('E2801170');
    http.expectNone((request) => request.method === 'DELETE');

    await clickIn(dialog(), 'Delete prefix');
    http.expectOne({ method: 'DELETE', url: `${PREFIXES_URL}/${UNIQLO.id}` }).flush(UNIQLO);
    await flushList([UNKNOWN]);

    expect(rowTexts()).toEqual([expect.stringContaining('3034F4')]);
  });

  it('keeps the prefix when the confirmation is cancelled', async () => {
    const page = await renderPrefixes([UNIQLO]);
    await click(buttonLabelled(page, 'Delete E2801170'));
    await clickIn(dialog(), 'Cancel');

    http.expectNone((request) => request.method === 'DELETE');
    expect(rowTexts()).toHaveLength(1);
  });

  async function renderPrefixes(items: IgnoredPrefix[]): Promise<HTMLElement> {
    fixture.detectChanges();
    await flushList(items);
    return fixture.nativeElement as HTMLElement;
  }

  async function flushList(items: IgnoredPrefix[]): Promise<void> {
    const req = http.expectOne((request) => isList(request));
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('10');
    req.flush({ data: items, meta: { total: items.length, page: 1, limit: 10, lastPage: 1 } });
    await settle();
  }

  async function settle(): Promise<void> {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function openCreate(): Promise<void> {
    await clickIn(fixture.nativeElement as HTMLElement, 'Add prefix');
  }

  async function typePrefix(value: string): Promise<void> {
    await typeInto('#ignored-prefix', value);
  }

  async function typeInto(selector: string, value: string): Promise<void> {
    const control = field(selector);
    control.value = value;
    control.dispatchEvent(new Event('input'));
    await settle();
  }

  async function clickIn(root: Element, label: string): Promise<void> {
    const button = Array.from(root.querySelectorAll('button')).find((item) => item.textContent?.trim() === label);
    expect(button, `button "${label}"`).toBeDefined();
    await click(button as HTMLButtonElement);
  }

  async function click(button: HTMLButtonElement): Promise<void> {
    button.click();
    await settle();
  }

  function rowTexts(): (string | null)[] {
    return Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'), (row) => row.textContent);
  }
});

function isList(request: HttpRequest<unknown>): boolean {
  return request.method === 'GET' && request.url === PREFIXES_URL;
}

function buttonLabelled(root: Element, label: string): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  if (!button) {
    throw new Error(`No button labelled "${label}"`);
  }
  return button;
}

/** The open PrimeNG dialog, wherever it was attached. */
function dialog(): HTMLElement {
  const element = document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]');
  if (!element) {
    throw new Error('No dialog is open');
  }
  return element;
}

function field(selector: string): HTMLInputElement {
  const element = document.querySelector<HTMLInputElement>(selector);
  if (!element) {
    throw new Error(`No field ${selector}`);
  }
  return element;
}
