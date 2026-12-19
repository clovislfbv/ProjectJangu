import { TestBed } from '@angular/core/testing';
import { FAVORITES_STORAGE_KEY, FavoritesService } from './favorites.service';

describe('FavoritesService', () => {
    const movie = { type: 'movie' as const, id: 550, title: 'Fight Club', imagePath: '/fight-club.jpg' };
    const tvShow = { type: 'tv' as const, id: 1396, title: 'Breaking Bad', imagePath: '/bb.jpg' };

    beforeEach(() => localStorage.removeItem(FAVORITES_STORAGE_KEY));
    afterEach(() => localStorage.removeItem(FAVORITES_STORAGE_KEY));

    function createService(): FavoritesService {
        return TestBed.inject(FavoritesService);
    }

    it('starts empty', () => {
        expect(createService().items()).toEqual([]);
    });

    it('adds a favorite and saves it in localStorage', () => {
        const service = createService();

        expect(service.toggle(movie)).toBeTrue();

 expect(service.isFavorite('movie', 550)).toBeTrue();
 const stored = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY)!);
        expect(stored.length).toBe(1);
        expect(stored[0].title).toBe('Fight Club');
    });

    it('removes the favorite on the second toggle', () => {
        const service = createService();
        service.toggle(movie);

 expect(service.toggle(movie)).toBeFalse();

        expect(service.isFavorite('movie', 550)).toBeFalse();
        expect(JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY)!)).toEqual([]);
    });

    it('keeps the same id separate for each type', () => {
        const service = createService();
        service.toggle({ ...movie, id: 1 });

        expect(service.isFavorite('movie', 1)).toBeTrue();
        expect(service.isFavorite('tv', 1)).toBeFalse();
 expect(service.isFavorite('actor', 1)).toBeFalse();
    });

    it('lists the most recent favorite first', () => {
        const service = createService();
        service.toggle(movie);
 service.toggle(tvShow);

 expect(service.items().map((item) => item.id)).toEqual([1396, 550]);
    });

    it('removes a favorite explicitly', () => {
        const service = createService();
        service.toggle(movie);
        service.toggle(tvShow);

        service.remove('movie', 550);

 expect(service.items().map((item) => item.id)).toEqual([1396]);
    });

    it('loads saved favorites and ignores invalid or duplicated entries', () => {
 localStorage.setItem(
     FAVORITES_STORAGE_KEY,
     JSON.stringify([
  { type: 'movie', id: 550, title: 'Fight Club', imagePath: null, addedAt: 2 },
         { type: 'movie', id: 550, title: 'Doublon', imagePath: null, addedAt: 1 },
         { type: 'book', id: 1, title: 'Type inconnu', imagePath: null, addedAt: 1 },
  { type: 'tv', id: -3, title: 'Id invalide', imagePath: null, addedAt: 1 },
  { type: 'actor', id: 287, title: '', imagePath: null, addedAt: 1 },
         'nope',
  null,
     ]),
        );

        const items = createService().items();

        expect(items.length).toBe(1);
        expect(items[0].title).toBe('Fight Club');
    });

    it('survives corrupted storage content', () => {
 localStorage.setItem(FAVORITES_STORAGE_KEY, '{pas du json');
 expect(createService().items()).toEqual([]);

 TestBed.resetTestingModule();
        localStorage.setItem(FAVORITES_STORAGE_KEY, '{"not":"an array"}');
 expect(createService().items()).toEqual([]);
    });

    it('stays usable when localStorage refuses to save', () => {
        const service = createService();
        spyOn(localStorage, 'setItem').and.throwError('QuotaExceededError');

 expect(service.toggle(movie)).toBeTrue();
        expect(service.isFavorite('movie', 550)).toBeTrue();
    });

    it('reloads favorites changed in another tab', () => {
        const service = createService();
        localStorage.setItem(
     FAVORITES_STORAGE_KEY,
     JSON.stringify([{ type: 'actor', id: 287, title: 'Brad Pitt', imagePath: null, addedAt: 1 }]),
        );

        window.dispatchEvent(new StorageEvent('storage', { key: FAVORITES_STORAGE_KEY }));

        expect(service.isFavorite('actor', 287)).toBeTrue();
    });
});
