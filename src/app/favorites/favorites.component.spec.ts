import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FAVORITES_STORAGE_KEY, FavoriteItem, FavoritesService } from '../favorites.service';
import { FavoritesComponent } from './favorites.component';

describe('FavoritesComponent', () => {
    let fixture: ComponentFixture<FavoritesComponent>;
    let service: FavoritesService;

    const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    beforeEach(async () => {
        localStorage.removeItem(FAVORITES_STORAGE_KEY);
 await TestBed.configureTestingModule({ imports: [FavoritesComponent] }).compileComponents();

        service = TestBed.inject(FavoritesService);
        fixture = TestBed.createComponent(FavoritesComponent);
    });

    afterEach(() => localStorage.removeItem(FAVORITES_STORAGE_KEY));

    it('shows an explanation when there are no favorites', () => {
 fixture.detectChanges();

        expect(text()).toContain("Vous n'avez pas encore de favoris");
        expect(fixture.nativeElement.querySelector('.favorite-card')).toBeNull();
    });

    it('groups favorites by movies, series and actors', () => {
        service.toggle({ type: 'actor', id: 287, title: 'Brad Pitt', imagePath: null });
        service.toggle({ type: 'tv', id: 1396, title: 'Breaking Bad', imagePath: '/bb.jpg' });
 service.toggle({ type: 'movie', id: 550, title: 'Fight Club', imagePath: '/fc.jpg' });
        fixture.detectChanges();

 const headings = Array.from(fixture.nativeElement.querySelectorAll('h3') as NodeListOf<HTMLElement>)
     .map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim());
        expect(headings).toEqual(['Films (1)', 'Séries (1)', 'Acteurs (1)']);
        expect(text()).toContain('Fight Club');
        expect(text()).toContain('Breaking Bad');
 expect(text()).toContain('Brad Pitt');
    });

    it('uses a placeholder when there is no image', () => {
        service.toggle({ type: 'actor', id: 287, title: 'Brad Pitt', imagePath: null });
 fixture.detectChanges();

        const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
        expect(image.getAttribute('src')).toBe('/assets/placeholder-profile.png');
    });

    it('emits the favorite to open when its card is clicked', () => {
        service.toggle({ type: 'movie', id: 550, title: 'Fight Club', imagePath: null });
        fixture.detectChanges();
        let opened: FavoriteItem | undefined;
 fixture.componentInstance.open.subscribe((item) => (opened = item));

        (fixture.nativeElement.querySelector('.favorite-open') as HTMLButtonElement).click();

        expect(opened?.type).toBe('movie');
        expect(opened?.id).toBe(550);
    });

    it('removes a favorite with its remove button', () => {
        service.toggle({ type: 'movie', id: 550, title: 'Fight Club', imagePath: null });
        fixture.detectChanges();

        (fixture.nativeElement.querySelector('.favorite-remove') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(service.isFavorite('movie', 550)).toBeFalse();
        expect(text()).toContain("Vous n'avez pas encore de favoris");
    });
});
