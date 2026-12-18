import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ApiCallService, MovieReview } from '../api-call.service';
import { ReviewsSectionComponent } from './reviews-section.component';

describe('ReviewsSectionComponent', () => {
    let fixture: ComponentFixture<ReviewsSectionComponent>;
    let component: ReviewsSectionComponent;
    let api: jasmine.SpyObj<ApiCallService>;

    const review = (id: string, overrides: Partial<MovieReview> = {}): MovieReview => ({
        id,
        author: `Author ${id}`,
        content: `Content ${id}`,
        created_at: '2024-01-01T00:00:00.000Z',
        iso_639_1: 'fr',
 ...overrides,
    });

    const reviews = [
 review('a', { created_at: '2024-01-03T00:00:00.000Z', author_details: { rating: 8 } }),
 review('b', { created_at: '2024-01-02T00:00:00.000Z', iso_639_1: 'en', author_details: { rating: 4 } }),
        review('c', { created_at: '2024-01-01T00:00:00.000Z' }),
        review('d', { created_at: '2023-01-01T00:00:00.000Z', author_details: { rating: 10 } }),
    ];

    const cards = (): HTMLElement[] => Array.from(fixture.nativeElement.querySelectorAll('.review-card'));

    beforeEach(async () => {
 api = jasmine.createSpyObj<ApiCallService>('ApiCallService', [
     'getAllMovieReviews', 'getAllTvReviews', 'translateText', 'getUserLanguageCode',
        ]);
        api.getUserLanguageCode.and.returnValue('fr');
        api.getAllTvReviews.and.returnValue(of(reviews));
 api.getAllMovieReviews.and.returnValue(of([]));
        api.translateText.and.returnValue(of('Contenu traduit'));

 await TestBed.configureTestingModule({
     imports: [ReviewsSectionComponent],
     providers: [{ provide: ApiCallService, useValue: api }],
 }).compileComponents();

 fixture = TestBed.createComponent(ReviewsSectionComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('mediaId', 1399);
        fixture.componentRef.setInput('originalLanguage', 'en');
        fixture.detectChanges();
    });

    it('loads the TV reviews and shows the first three of them', () => {
        expect(api.getAllTvReviews).toHaveBeenCalledWith(1399, 'en');
        expect(api.getAllMovieReviews).not.toHaveBeenCalled();
        expect(component.totalReviews).toBe(4);
        expect(cards().length).toBe(3);
        expect(fixture.nativeElement.querySelector('.reviews-count').textContent).toContain('4');
    });

    it('loads the movie reviews when the kind is movie', () => {
        fixture.componentRef.setInput('kind', 'movie');
        fixture.detectChanges();

        expect(api.getAllMovieReviews).toHaveBeenCalledWith(1399, 'en');
    });

    it('shows every review after clicking the toggle button', () => {
 const toggle: HTMLButtonElement = fixture.nativeElement.querySelector('.reviews-toggle');
        toggle.click();
        fixture.detectChanges();

 expect(cards().length).toBe(4);
    });

    it('displays the average of the given ratings', () => {
 const chip: HTMLElement = fixture.nativeElement.querySelector('.reviews-header .chip.rating');

        expect(chip.textContent).toContain('7.3');
    });

    it('sorts reviews by rating and keeps unrated reviews last', () => {
        component.setReviewSort('best');
        expect(component.sortedReviews.map(({ id }) => id)).toEqual(['d', 'a', 'b', 'c']);

        component.setReviewSort('worst');
        expect(component.sortedReviews.map(({ id }) => id)).toEqual(['b', 'a', 'd', 'c']);

        component.setReviewSort('oldest');
 expect(component.sortedReviews.map(({ id }) => id)).toEqual(['d', 'c', 'b', 'a']);
    });

    it('translates only the visible reviews that are not in the user language', () => {
        expect(api.translateText).toHaveBeenCalledTimes(1);
        expect(api.translateText).toHaveBeenCalledWith('Content b', 'en', 'fr');
 expect(component.isShowingTranslation(reviews[1])).toBeTrue();

        component.toggleOriginal(reviews[1]);
        expect(component.isShowingTranslation(reviews[1])).toBeFalse();
    });

    it('shows a series-specific message when there is no review', () => {
 api.getAllTvReviews.and.returnValue(of([]));
        fixture.componentRef.setInput('mediaId', 1400);
        fixture.detectChanges();

 expect((fixture.nativeElement as HTMLElement).textContent).toContain('Aucun avis pour cette série');
    });

    it('ignores reviews without content', () => {
        api.getAllTvReviews.and.returnValue(of([review('x', { content: '   ' }), review('y')]));
        fixture.componentRef.setInput('mediaId', 1401);
        fixture.detectChanges();

        expect(component.reviews.map(({ id }) => id)).toEqual(['y']);
    });
});
