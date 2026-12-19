import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FAVORITES_STORAGE_KEY, FavoritesService } from '../favorites.service';
import { FavoriteButtonComponent } from './favorite-button.component';

describe('FavoriteButtonComponent', () => {
    let fixture: ComponentFixture<FavoriteButtonComponent>;
    let service: FavoritesService;

    const getButton = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    beforeEach(async () => {
 localStorage.removeItem(FAVORITES_STORAGE_KEY);
 await TestBed.configureTestingModule({ imports: [FavoriteButtonComponent] }).compileComponents();

        service = TestBed.inject(FavoritesService);
        fixture = TestBed.createComponent(FavoriteButtonComponent);
 fixture.componentRef.setInput('entityType', 'movie');
 fixture.componentRef.setInput('entityId', 550);
        fixture.componentRef.setInput('title', 'Fight Club');
        fixture.componentRef.setInput('imagePath', '/fight-club.jpg');
        fixture.detectChanges();
    });

    afterEach(() => localStorage.removeItem(FAVORITES_STORAGE_KEY));

    it('is not pressed when the content is not in favorites', () => {
        expect(getButton().getAttribute('aria-pressed')).toBe('false');
        expect(getButton().getAttribute('aria-label')).toBe('Ajouter aux favoris');
    });

    it('adds the content to favorites on click', () => {
        getButton().click();
 fixture.detectChanges();

        expect(service.isFavorite('movie', 550)).toBeTrue();
 expect(service.items()[0].imagePath).toBe('/fight-club.jpg');
        expect(getButton().getAttribute('aria-pressed')).toBe('true');
        expect(getButton().getAttribute('aria-label')).toBe('Retirer des favoris');
        expect(getButton().classList).toContain('active');
    });

    it('removes the content from favorites on a second click', () => {
 getButton().click();
        getButton().click();
        fixture.detectChanges();

        expect(service.isFavorite('movie', 550)).toBeFalse();
        expect(getButton().getAttribute('aria-pressed')).toBe('false');
    });

    it('shows the favorite state saved earlier', () => {
 service.toggle({ type: 'movie', id: 550, title: 'Fight Club', imagePath: null });
 fixture.detectChanges();

        expect(getButton().getAttribute('aria-pressed')).toBe('true');
    });
});
