import { Component, Input, OnChanges, OnDestroy, SimpleChanges, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SafeHtml } from '@angular/platform-browser';
import { Observable, Subscription } from 'rxjs';
import { ApiCallService, MovieReview } from '../api-call.service';
import { REVIEW_LABELS, ReviewLabels } from '../movie-detail-overlay/review-labels';
import { ReviewRendererService } from '../movie-detail-overlay/review-renderer.service';

/** Ordres de tri des avis : `default` garde l'ordre du service (langue de l'utilisateur, puis récents). */
export type ReviewSort = 'default' | 'recent' | 'oldest' | 'best' | 'worst';
const REVIEW_SORT_OPTIONS: readonly ReviewSort[] = ['default', 'recent', 'oldest', 'best', 'worst'];

/** Au-delà de cette longueur, un avis est replié avec un bouton « Lire la suite ». */
const REVIEW_PREVIEW_LENGTH = 400;
/** Nombre d'avis affichés avant le bouton « Voir plus d'avis ». */
const REVIEWS_INITIAL_COUNT = 3;

type TranslationStatus = 'loading' | 'done' | 'error';

/**
 * Section « Avis des utilisateurs » d'un film ou d'une série : chargement des avis TMDB
 * (toutes langues), tri, traduction à la demande, repli des longs textes et spoilers.
 */
@Component({
    selector: 'app-reviews-section',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './reviews-section.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['../overlay.shared.css', './reviews-section.component.css'],
})
export class ReviewsSectionComponent implements OnChanges, OnDestroy {
    /** Identifiant TMDB du film ou de la série. */
    @Input() mediaId: number | null | undefined;
    @Input() kind: 'movie' | 'tv' = 'tv';
    /** Langue originale du film / de la série (ISO 639-1), interrogée en plus des autres. */
    @Input() originalLanguage?: string;

    reviews: MovieReview[] = [];
    reviewsLoaded = false;
    totalReviews = 0;
    showAllReviews = false;
    reviewSort: ReviewSort = 'default';
    readonly reviewSortOptions = REVIEW_SORT_OPTIONS;

    private readonly api = inject(ApiCallService);
    private readonly reviewRenderer = inject(ReviewRendererService);
    private loadSubscription?: Subscription;
    private sortedCache: { source: MovieReview[]; sort: ReviewSort; result: MovieReview[] } | null = null;
    private expandedReviewIds = new Set<string>();
    /** Traductions des avis, par id d'avis. */
    private translations = new Map<string, { status: TranslationStatus; text?: string }>();
    /** Avis traduits pour lesquels l'utilisateur a choisi d'afficher l'original. */
    private originalShownIds = new Set<string>();
    private translationSubscriptions = new Subscription();

    ngOnChanges(changes: SimpleChanges): void {
        if (changes['mediaId'] || changes['kind']) this.loadReviews();
    }

    ngOnDestroy(): void {
 this.loadSubscription?.unsubscribe();
        this.translationSubscriptions.unsubscribe();
    }

    /** Langue de l'utilisateur (ISO 639-1), cible des traductions. */
    get userLanguage(): string {
        return this.api.getUserLanguageCode();
    }

    private resetReviews(): void {
 this.loadSubscription?.unsubscribe();
        this.reviews = [];
        this.reviewsLoaded = false;
 this.totalReviews = 0;
        this.showAllReviews = false;
 this.reviewSort = 'default';
        this.sortedCache = null;
        this.expandedReviewIds.clear();
        this.translations.clear();
        this.originalShownIds.clear();
 this.translationSubscriptions.unsubscribe();
        this.translationSubscriptions = new Subscription();
    }

    private loadReviews(): void {
        this.resetReviews();
 const mediaId = this.mediaId;
        if (!mediaId) return;

        const request$: Observable<MovieReview[]> =
     this.kind === 'movie'
  ? this.api.getAllMovieReviews(mediaId, this.originalLanguage)
         : this.api.getAllTvReviews(mediaId, this.originalLanguage);

        this.loadSubscription = request$.subscribe({
            next: (reviews) => {
  this.reviews = reviews.filter((review) => review.content?.trim());
  this.totalReviews = this.reviews.length;
         this.reviewsLoaded = true;
         this.translateVisibleReviews();
     },
     error: () => {
  this.reviews = [];
  this.reviewsLoaded = true;
     },
        });
    }

    // ----- Tri, pagination, note moyenne -----

    /** Avis triés selon `reviewSort` (résultat mis en cache tant que la liste et l'ordre ne changent pas). */
    get sortedReviews(): MovieReview[] {
        if (this.reviewSort === 'default') return this.reviews;
        const cache = this.sortedCache;
        if (cache && cache.source === this.reviews && cache.sort === this.reviewSort) return cache.result;

 const time = (review: MovieReview) => Date.parse(review.created_at) || 0;
 const rating = (review: MovieReview) => {
            const value = review.author_details?.rating;
     return typeof value === 'number' && value > 0 ? value : null;
        };
 const newestFirst = (a: MovieReview, b: MovieReview) => time(b) - time(a);

        const result = [...this.reviews].sort((a, b) => {
     switch (this.reviewSort) {
         case 'oldest':
      return time(a) - time(b);
         case 'best':
  case 'worst': {
      const ratingA = rating(a);
      const ratingB = rating(b);
      // Les avis sans note passent toujours après les avis notés.
      if (ratingA === null || ratingB === null) {
          return ratingA === ratingB ? newestFirst(a, b) : ratingA === null ? 1 : -1;
      }
      if (ratingA !== ratingB) return this.reviewSort === 'best' ? ratingB - ratingA : ratingA - ratingB;
      return newestFirst(a, b);
  }
  default:
      return newestFirst(a, b);
            }
        });
        this.sortedCache = { source: this.reviews, sort: this.reviewSort, result };
        return result;
    }

    get visibleReviews(): MovieReview[] {
        const sorted = this.sortedReviews;
        return this.showAllReviews ? sorted : sorted.slice(0, REVIEWS_INITIAL_COUNT);
    }

    setReviewSort(value: string): void {
        const sort = REVIEW_SORT_OPTIONS.find((option) => option === value);
        if (!sort || sort === this.reviewSort) return;
        this.reviewSort = sort;
 this.translateVisibleReviews();
    }

    getReviewSortLabel(sort: ReviewSort): string {
        const labels = this.getReviewLabels();
        switch (sort) {
     case 'recent':
  return labels.sortRecent;
            case 'oldest':
         return labels.sortOldest;
     case 'best':
  return labels.sortBest;
     case 'worst':
  return labels.sortWorst;
     default:
  return labels.sortDefault;
        }
    }

    get hasMoreReviews(): boolean {
        return this.reviews.length > REVIEWS_INITIAL_COUNT;
    }

    toggleAllReviews(): void {
 this.showAllReviews = !this.showAllReviews;
        this.translateVisibleReviews();
    }

    /** Note moyenne des avis qui en donnent une (sur 10), ou null. */
    get reviewsAverageRating(): number | null {
 const ratings = this.reviews
     .map((review) => review.author_details?.rating)
     .filter((rating): rating is number => typeof rating === 'number' && rating > 0);
        if (ratings.length === 0) return null;
        return ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;
    }

    trackReview(_index: number, review: MovieReview): string {
        return review.id;
    }

    // ----- Traduction -----

    /** Un avis est traduit s'il n'est pas dans la langue de l'utilisateur. */
    needsTranslation(review: MovieReview): boolean {
        return !!review.iso_639_1 && review.iso_639_1 !== this.userLanguage;
    }

    /** Traduit les avis affichés (les traductions sont demandées au fur et à mesure). */
    private translateVisibleReviews(): void {
        for (const review of this.visibleReviews) {
     if (this.needsTranslation(review) && !this.translations.has(review.id)) {
  this.requestTranslation(review);
     }
 }
    }

    private requestTranslation(review: MovieReview): void {
        this.translations.set(review.id, { status: 'loading' });
 this.translationSubscriptions.add(
     this.api.translateText(review.content.trim(), review.iso_639_1!, this.userLanguage).subscribe({
  next: (text) => this.translations.set(review.id, { status: 'done', text }),
         error: () => this.translations.set(review.id, { status: 'error' }),
     }),
        );
    }

    retryTranslation(review: MovieReview): void {
 this.requestTranslation(review);
    }

    getTranslationStatus(review: MovieReview): TranslationStatus | null {
 return this.translations.get(review.id)?.status ?? null;
    }

    /** Vrai quand c'est la traduction qui est affichée (et non l'original). */
    isShowingTranslation(review: MovieReview): boolean {
        return this.getTranslationStatus(review) === 'done' && !this.originalShownIds.has(review.id);
    }

    /** Bascule entre la version traduite et la version originale de l'avis. */
    toggleOriginal(review: MovieReview): void {
        if (this.originalShownIds.has(review.id)) {
     this.originalShownIds.delete(review.id);
        } else {
     this.originalShownIds.add(review.id);
        }
    }

    /** Langue du texte affiché, pour l'attribut `lang` (lecteurs d'écran, césure). */
    getDisplayedLanguage(review: MovieReview): string | null {
 return this.isShowingTranslation(review) ? this.userLanguage : (review.iso_639_1 ?? null);
    }

    private getDisplayedContent(review: MovieReview): string {
        const translated = this.translations.get(review.id)?.text;
        return (this.isShowingTranslation(review) && translated ? translated : review.content ?? '').trim();
    }

    /** Nom de la langue dans la langue de l'utilisateur (ex. « anglais »). */
    getLanguageName(code: string | undefined): string {
 if (!code) return '';
        try {
     return new Intl.DisplayNames([this.userLanguage], { type: 'language' }).of(code) ?? code;
        } catch {
     return code.toUpperCase();
        }
    }

    getTranslatedFromLabel(review: MovieReview): string {
 return this.getReviewLabels().translatedFrom(this.getLanguageName(review.iso_639_1));
    }

    getOriginalLabel(review: MovieReview): string {
        return this.getReviewLabels().original(this.getLanguageName(review.iso_639_1));
    }

    // ----- Texte, auteur, avatar -----

    isReviewLong(review: MovieReview): boolean {
        return this.getDisplayedContent(review).length > REVIEW_PREVIEW_LENGTH;
    }

    isReviewExpanded(review: MovieReview): boolean {
        return this.expandedReviewIds.has(review.id);
    }

    toggleReview(review: MovieReview): void {
        if (this.expandedReviewIds.has(review.id)) {
     this.expandedReviewIds.delete(review.id);
        } else {
     this.expandedReviewIds.add(review.id);
        }
    }

    getReviewText(review: MovieReview): string {
        const content = this.getDisplayedContent(review);
        if (!this.isReviewLong(review) || this.isReviewExpanded(review)) return content;
 const cut = content.slice(0, REVIEW_PREVIEW_LENGTH);
 const lastSpace = cut.lastIndexOf(' ');
 const preview = (lastSpace > REVIEW_PREVIEW_LENGTH * 0.6 ? cut.slice(0, lastSpace) : cut)
     .trimEnd()
     // Balise coupée net par l'aperçu (« [spoil ») : on ne l'affiche pas.
     .replace(/\\?\[\/?[a-z]*\\?$/i, '');
        // Un spoiler coupé par l'aperçu doit rester masqué : on referme sa balise.
        const opened = (preview.match(/\\?\[spoiler\\?\]/gi) ?? []).length;
        const closed = (preview.match(/\\?\[\/spoiler\\?\]/gi) ?? []).length;
        return `${preview}${opened > closed ? '[/spoiler]' : ''}…`;
    }

    /** Un clic (ou Entrée / Espace) sur un spoiler masqué le révèle ; un spoiler révélé reste affiché. */
    onReviewContentClick(event: Event): void {
 const spoiler = (event.target as Element | null)?.closest('.spoiler');
        if (!spoiler || spoiler.classList.contains('is-revealed')) return;
        // Évite d'ouvrir un lien placé dans un spoiler encore masqué.
        event.preventDefault();
        spoiler.classList.add('is-revealed');
 spoiler.setAttribute('aria-expanded', 'true');
    }

    onReviewContentKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') this.onReviewContentClick(event);
    }

    /** Texte de l'avis (éventuellement tronqué) rendu en HTML : Markdown, LaTeX et liens cliquables. */
    getReviewHtml(review: MovieReview): SafeHtml {
        return this.reviewRenderer.render(this.getReviewText(review));
    }

    getReviewAuthor(review: MovieReview): string {
        return (
     review.author_details?.name?.trim() ||
     review.author?.trim() ||
     review.author_details?.username?.trim() ||
     this.getReviewLabels().anonymous
        );
    }

    getReviewInitial(review: MovieReview): string {
 return this.getReviewAuthor(review).charAt(0).toUpperCase();
    }

    /**
     * TMDB renvoie soit un chemin d'image (« /abc.jpg »), soit une ancienne URL
     * Gravatar préfixée d'un slash (« /https://secure.gravatar.com/... »).
     */
    getReviewAvatarUrl(review: MovieReview): string | null {
        const path = review.author_details?.avatar_path;
        if (!path) return null;
        if (/^\/https?:\/\//.test(path)) return path.slice(1);
 return `https://image.tmdb.org/t/p/w92${path}`;
    }

    // ----- Libellés -----

    getReviewLabels(): ReviewLabels {
        return REVIEW_LABELS[this.userLanguage] ?? REVIEW_LABELS['en'];
    }

    /** Message affiché quand il n'y a aucun avis (« film » ou « série » selon le type). */
    getNoReviewsLabel(): string {
        const labels = this.getReviewLabels();
        return this.kind === 'tv' ? labels.noneTv : labels.none;
    }
}
