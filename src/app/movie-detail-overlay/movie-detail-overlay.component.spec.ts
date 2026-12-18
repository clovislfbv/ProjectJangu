import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ApiCallService, Movie, MovieReview } from '../api-call.service';
import { MovixUrlService } from '../movix-url';
import { WebflixUrlService } from '../webflix-url';
import { MovieDetailOverlayComponent } from './movie-detail-overlay.component';

describe('MovieDetailOverlayComponent', () => {
    let component: MovieDetailOverlayComponent;
    let fixture: ComponentFixture<MovieDetailOverlayComponent>;
    let apiCall: jasmine.SpyObj<ApiCallService>;
    let movixUrl: jasmine.SpyObj<MovixUrlService>;

    const movie = (id: number, overrides: Partial<Movie> = {}): Movie => ({
        adult: false, backdrop_path: '', genre_ids: [], id, original_language: 'en',
        original_title: `Movie ${id}`, overview: 'Overview', popularity: id,
        poster_path: `/movie-${id}.jpg`, release_date: '2026-01-01', title: `Movie ${id}`,
        video: false, vote_average: 7.5, vote_count: 10, ...overrides,
    });

    const review = (n: number, overrides: Partial<MovieReview> = {}): MovieReview => ({
        id: `r${n}`, author: `Author ${n}`, content: `Review ${n}`,
        created_at: '2026-01-01T00:00:00.000Z',
        author_details: { name: '', username: `user${n}`, avatar_path: null, rating: n * 2 },
        url: `https://www.themoviedb.org/review/r${n}`, ...overrides,
    });

    const fakeTranslate = (text: string, source: string, target: string) => of(`[${source}->${target}] ${text}`);

    beforeEach(async () => {
        apiCall = jasmine.createSpyObj<ApiCallService>('ApiCallService', [
            'getMovieGenres', 'getMovieCredits', 'getMovieVideos', 'getMovieDetails',
            'getStreamingLinksForTmdbMovie', 'getMovieRecommendations', 'getYouTubeVideoStats',
            'getMovieOverview', 'getAllMovieReviews', 'translateText', 'getUserLanguageCode',
        ]);
        apiCall.getUserLanguageCode.and.returnValue('fr');
        apiCall.getAllMovieReviews.and.returnValue(of([
            review(1, { iso_639_1: 'fr' }), review(2, { iso_639_1: 'en' }), review(3, { iso_639_1: 'es' }),
            review(4, { iso_639_1: 'en' }), review(5, { iso_639_1: 'en', content: '   ' }),
        ]));
        apiCall.translateText.and.callFake(fakeTranslate);
        apiCall.getMovieGenres.and.returnValue(of({ genres: [] }));
        apiCall.getMovieCredits.and.returnValue(of({ id: 1, cast: [], crew: [] }));
        apiCall.getMovieVideos.and.returnValue(of({ id: 1, results: [] }));
        apiCall.getMovieDetails.and.returnValue(of({ id: 1, runtime: 120 }));
        apiCall.getStreamingLinksForTmdbMovie.and.returnValue(of([]));
        apiCall.getMovieRecommendations.and.returnValue(of({
            page: 1, total_pages: 1, total_results: 6,
            results: [movie(1), movie(2), movie(2), movie(3, { adult: true }),
                movie(4, { poster_path: '' }), movie(5)],
        }));
        movixUrl = jasmine.createSpyObj<MovixUrlService>('MovixUrlService', [], {
            baseUrl: 'https://movix.example',
            baseUrl$: of('https://movix.example'),
        });

        await TestBed.configureTestingModule({
            imports: [MovieDetailOverlayComponent],
            providers: [
                { provide: ApiCallService, useValue: apiCall },
                { provide: MovixUrlService, useValue: movixUrl },
                { provide: WebflixUrlService, useValue: { baseUrl: 'https://webflix.example', baseUrl$: of('https://webflix.example') } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(MovieDetailOverlayComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('movie', movie(1));
        fixture.detectChanges();
    });

    it('loads and displays unique safe recommendations with posters', () => {
        expect(apiCall.getMovieRecommendations).toHaveBeenCalledWith(1);
        expect(component.recommendations.map(({ id }) => id)).toEqual([2, 5]);
        expect(fixture.nativeElement.querySelectorAll('.recommendation-item').length).toBe(2);
    });

    it('emits the selected recommendation', () => {
        const selected: Movie[] = [];
        component.selectMovie.subscribe(value => selected.push(value));

        const button: HTMLButtonElement = fixture.nativeElement.querySelector('.recommendation-item');
        button.click();

        expect(selected.map(({ id }) => id)).toEqual([2]);
    });

    describe('user reviews', () => {
        const cards = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('.review-card'));
        const textOf = (card: HTMLElement) => card.querySelector('.review-content')!.textContent!.trim();

        it('loads the reviews of every language for the movie, skipping empty ones', () => {
            expect(apiCall.getAllMovieReviews).toHaveBeenCalledWith(1, 'en');
            expect(component.reviews.map(({ id }) => id)).toEqual(['r1', 'r2', 'r3', 'r4']);
            expect(cards().length).toBe(3);
        });

it('translates only the visible reviews that are not in the user language', () => {
expect(apiCall.translateText.calls.allArgs()).toEqual([
['Review 2', 'en', 'fr'],
['Review 3', 'es', 'fr'],
]);
const [french, english] = cards();
expect(french.querySelector('.review-translation')).toBeNull();
expect(textOf(french)).toBe('Review 1');
expect(textOf(english)).toBe('[en->fr] Review 2');
expect(english.querySelector('.review-translation')!.textContent).toContain('Traduit de l’anglais');
expect(english.querySelector('.review-content')!.getAttribute('lang')).toBe('fr');
});

it('translates the remaining reviews when every review is shown', () => {
const toggle: HTMLButtonElement = fixture.nativeElement.querySelector('.reviews-toggle');
toggle.click();
fixture.detectChanges();
expect(cards().length).toBe(4);
expect(apiCall.translateText).toHaveBeenCalledWith('Review 4', 'en', 'fr');
});

it('switches from the translation to the original and back', () => {
const english = cards()[1];
const switchButton = () => english.querySelector<HTMLButtonElement>('.review-translation .link-btn')!;

expect(switchButton().textContent).toContain('Voir l’original');
switchButton().click();
fixture.detectChanges();
expect(textOf(english)).toBe('Review 2');
expect(english.querySelector('.review-content')!.getAttribute('lang')).toBe('en');
expect(english.querySelector('.review-translation')!.textContent).toContain('Version originale (anglais)');
expect(switchButton().textContent).toContain('Voir la traduction');

switchButton().click();
fixture.detectChanges();
expect(textOf(english)).toBe('[en->fr] Review 2');
});

it('shows the original with a retry button when the translation fails', () => {
apiCall.translateText.and.returnValue(throwError(() => new Error('down')));
fixture.componentRef.setInput('movie', movie(2));
fixture.detectChanges();
const english = cards()[1];
expect(textOf(english)).toBe('Review 2');
expect(english.querySelector('.review-translation')!.textContent).toContain('Traduction indisponible');

apiCall.translateText.and.callFake(fakeTranslate);
english.querySelector<HTMLButtonElement>('.review-translation .link-btn')!.click();
fixture.detectChanges();
expect(textOf(english)).toBe('[en->fr] Review 2');
});

it('computes the average rating of the reviews', () => {
expect(component.reviewsAverageRating).toBe(5);
});

it('truncates long reviews until expanded', () => {
const long = review(9, { content: 'mot '.repeat(200), iso_639_1: 'fr' });
expect(component.isReviewLong(long)).toBeTrue();
expect(component.getReviewText(long).endsWith('…')).toBeTrue();
component.toggleReview(long);
expect(component.getReviewText(long)).toBe(long.content.trim());
});

it('resolves TMDB and legacy Gravatar avatar paths', () => {
expect(component.getReviewAvatarUrl(review(1, { author_details: { avatar_path: '/a.jpg' } })))
.toBe('https://image.tmdb.org/t/p/w92/a.jpg');
expect(component.getReviewAvatarUrl(review(1, { author_details: { avatar_path: '/https://secure.gravatar.com/avatar/x.jpg' } })))
.toBe('https://secure.gravatar.com/avatar/x.jpg');
expect(component.getReviewAvatarUrl(review(1, { author_details: {} }))).toBeNull();
});

it('shows a message when there is no review', () => {
apiCall.getAllMovieReviews.and.returnValue(of([]));
fixture.componentRef.setInput('movie', movie(2));
fixture.detectChanges();
expect(cards().length).toBe(0);
expect(fixture.nativeElement.querySelector('.reviews .muted-text')).not.toBeNull();
});
});

    afterEach(() => localStorage.removeItem('projectJanguHiddenLinksUnlocked'));

    it('hides the Movix and Webflix links until the feedback code is sent', () => {
        localStorage.removeItem('projectJanguHiddenLinksUnlocked');
        fixture.detectChanges();

        const text = fixture.nativeElement.textContent as string;
        expect(text).not.toContain('Movix');
        expect(text).not.toContain('Webflix');
    });

    it('builds the Movix link from the resolved base URL once unlocked', () => {
        localStorage.setItem('projectJanguHiddenLinksUnlocked', 'true');
        fixture.detectChanges();

        const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.provider-pill:nth-of-type(1)');

        expect(link.href).toBe('https://movix.example/movie/1');
    });
});
