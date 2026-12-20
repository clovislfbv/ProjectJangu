import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ApiCallService, MovieReview, REVIEW_LANGUAGES } from './api-call.service';

describe('ApiCallService', () => {
  let service: ApiCallService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ApiCallService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('rating sort minimum votes', () => {
    /** Lance la requête, renvoie la valeur de `vote_count.gte` (ou null) et répond pour clore la requête. */
    const minVotesOf = (call: () => { subscribe: (observer: () => void) => unknown }): string | null => {
      call().subscribe(() => undefined);
      const request = http.expectOne(() => true);
      const value = new URL(request.request.url, 'http://localhost').searchParams.get('vote_count.gte');
      request.flush({ page: 1, results: [{ id: 1 }], total_pages: 1, total_results: 1 });
      return value;
    };

    it('does not add a minimum when the sort is not by rating', () => {
      expect(minVotesOf(() => service.DiscoverMovies('title.asc', '2026', '', 'FR', 1))).toBeNull();
    });

    it('uses the full minimum with a rating sort and no other filter', () => {
      expect(minVotesOf(() => service.DiscoverMovies('vote_average.desc', '', '', '', 1))).toBe('300');
      expect(minVotesOf(() => service.discoverTvShows('vote_average.desc', '', '', '', 1))).toBe('200');
    });

    it('lowers the minimum as filters are added (French movies of 2026)', () => {
      expect(minVotesOf(() => service.DiscoverMovies('vote_average.desc', '2026', '', '', 1))).toBe('100');
      expect(minVotesOf(() => service.DiscoverMovies('vote_average.desc', '2026', '', 'FR', 1))).toBe('10');
      expect(minVotesOf(() => service.DiscoverMovies('vote_average.asc', '2026', '28', 'FR', 1))).toBe('10');
      expect(minVotesOf(() => service.discoverTvShows('vote_average.desc', '2026', '', 'FR', 1))).toBe('10');
    });
  });

  describe('getAllMovieReviews', () => {
    const review = (id: string, createdAt: string): MovieReview => ({
      id,
      author: id,
      content: `Content ${id}`,
      created_at: createdAt,
    });

    /** Réponses TMDB simulées : langue -> pages d'avis. */
    const pagesByLanguage: Record<string, MovieReview[][]> = {
      fr: [[review('fr-old', '2020-01-01T00:00:00Z')]],
      en: [[review('en-1', '2023-01-01T00:00:00Z')], [review('en-2', '2021-01-01T00:00:00Z')]],
      es: [[review('es-new', '2025-01-01T00:00:00Z')]],
      // Doublon : déjà renvoyé pour l'anglais, il ne doit apparaître qu'une fois.
      pt: [[review('en-1', '2023-01-01T00:00:00Z')]],
    };

    /** Répond à toutes les requêtes en attente, vague après vague (concurrence limitée). */
    const flushAll = (): string[] => {
      const urls: string[] = [];
      for (let pending = http.match(() => true); pending.length > 0; pending = http.match(() => true)) {
        for (const request of pending) {
          const url = new URL(request.request.url, 'http://localhost');
          urls.push(request.request.url);
          const language = url.searchParams.get('language')!;
          const page = Number(url.searchParams.get('page'));
          const pages = pagesByLanguage[language] ?? [];
          request.flush({
            id: 550,
            page,
            results: pages[page - 1] ?? [],
            total_pages: pages.length,
            total_results: pages.flat().length,
          });
        }
      }
      return urls;
    };

    beforeEach(() => spyOn(service, 'getUserLanguageCode').and.returnValue('fr'));

    it('queries every language and every page, then dedupes and sorts the reviews', () => {
      let result: MovieReview[] = [];
      service.getAllMovieReviews(550, 'ja').subscribe((reviews) => (result = reviews));
      const urls = flushAll();

      const languages = urls.map((url) => new URL(url, 'http://localhost').searchParams.get('language'));
      expect(new Set(languages)).toEqual(new Set(['fr', 'ja', ...REVIEW_LANGUAGES]));
      expect(urls).toContain('/api/tmdb/3/movie/550/reviews?language=en&page=2');

      // Langue de l'utilisateur d'abord, puis du plus récent au plus ancien.
      expect(result.map(({ id }) => id)).toEqual(['fr-old', 'es-new', 'en-1', 'en-2']);
      expect(result.map(({ iso_639_1 }) => iso_639_1)).toEqual(['fr', 'es', jasmine.any(String) as any, 'en']);
    });

    it('caches the reviews of a movie', () => {
      service.getAllMovieReviews(550).subscribe();
      flushAll();
      service.getAllMovieReviews(550).subscribe();
      http.expectNone(() => true);
    });

    it('ignores a language whose request fails', () => {
      let result: MovieReview[] = [];
      service.getAllMovieReviews(551).subscribe((reviews) => (result = reviews));
      for (let pending = http.match(() => true); pending.length > 0; pending = http.match(() => true)) {
        for (const request of pending) {
          const language = new URL(request.request.url, 'http://localhost').searchParams.get('language');
          if (language === 'en') {
            request.flush('boom', { status: 500, statusText: 'Server Error' });
          } else {
            request.flush({
              id: 551,
              page: 1,
              results: language === 'es' ? [review('es-1', '2024-01-01T00:00:00Z')] : [],
              total_pages: 1,
              total_results: 0,
            });
          }
        }
      }
      expect(result.map(({ id }) => id)).toEqual(['es-1']);
    });
  });

  describe('translateText', () => {
    it('posts the text to /api/translate and caches the result', () => {
      let translated = '';
      service.translateText('Hello', 'en', 'fr').subscribe((text) => (translated = text));
      const request = http.expectOne('/api/translate');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ text: 'Hello', source: 'en', target: 'fr' });
      request.flush({ translatedText: 'Bonjour' });
      expect(translated).toBe('Bonjour');

      service.translateText('Hello', 'en', 'fr').subscribe((text) => (translated = text));
      http.expectNone('/api/translate');
    });

    it('allows a retry after a failure', () => {
      let failed = false;
      service.translateText('Hello', 'en', 'fr').subscribe({ error: () => (failed = true) });
      http.expectOne('/api/translate').flush('down', { status: 502, statusText: 'Bad Gateway' });
      expect(failed).toBeTrue();

      let translated = '';
      service.translateText('Hello', 'en', 'fr').subscribe((text) => (translated = text));
      http.expectOne('/api/translate').flush({ translatedText: 'Bonjour' });
      expect(translated).toBe('Bonjour');
    });
  });
});
