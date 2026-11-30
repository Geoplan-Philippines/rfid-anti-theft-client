import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../../environments/environment';
import { PaginatedResponse, PaginationQuery } from '../../../core/api/pagination.model';
import { IgnoredPrefix, SaveIgnoredPrefixInput } from '../models/ignored-prefix.model';

/** CRUD client for the EPC prefixes the gate ignores (`/anti-theft/ignored-prefixes`). */
@Injectable({ providedIn: 'root' })
export class IgnoredPrefixesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/anti-theft/ignored-prefixes`;

  /** Sorted by prefix on the server. */
  list(query: PaginationQuery): Observable<PaginatedResponse<IgnoredPrefix>> {
    const params = new HttpParams().set('page', query.page).set('limit', query.limit);
    return this.http.get<PaginatedResponse<IgnoredPrefix>>(this.base, { params });
  }

  get(id: string): Observable<IgnoredPrefix> {
    return this.http.get<IgnoredPrefix>(`${this.base}/${id}`);
  }

  create(input: SaveIgnoredPrefixInput): Observable<IgnoredPrefix> {
    return this.http.post<IgnoredPrefix>(this.base, input);
  }

  update(id: string, input: Partial<SaveIgnoredPrefixInput>): Observable<IgnoredPrefix> {
    return this.http.patch<IgnoredPrefix>(`${this.base}/${id}`, input);
  }

  /** Resolves with the deleted prefix. */
  remove(id: string): Observable<IgnoredPrefix> {
    return this.http.delete<IgnoredPrefix>(`${this.base}/${id}`);
  }
}
