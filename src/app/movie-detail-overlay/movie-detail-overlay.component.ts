import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, OnInit, OnDestroy, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml, SafeResourceUrl } from '@angular/platform-browser';
import { ApiCallService, CastMember, Movie, MovieDetailsResponse, MovieReview, StreamingLink } from '../api-call.service';
import { Genre } from '../api-call.service';
import { ShareButtonComponent } from '../share-button/share-button.component';
import { FavoriteButtonComponent } from '../favorite-button/favorite-button.component';
import { MovixUrlService } from '../movix-url';
import { WebflixUrlService } from '../webflix-url';
import { hasEnhancedExperienceEnabled } from '../user-preferences';
import { Subscription } from 'rxjs';
import { DialogA11yDirective } from '../dialog-a11y.directive';
import { SwipeToCloseDirective } from '../swipe-to-close.directive';
import { REVIEW_LABELS, ReviewLabels } from './review-labels';
import { ReviewRendererService } from './review-renderer.service';

/** Ordres de tri des avis : `default` garde l'ordre du service (langue de l'utilisateur, puis récents). */
export type ReviewSort = 'default' | 'recent' | 'oldest' | 'best' | 'worst';
const REVIEW_SORT_OPTIONS: readonly ReviewSort[] = ['default', 'recent', 'oldest', 'best', 'worst'];

/** Au-delà de cette longueur, un avis est replié avec un bouton « Lire la suite ». */
const REVIEW_PREVIEW_LENGTH = 400;
/** Nombre d'avis affichés avant le bouton « Voir plus d'avis ». */
const REVIEWS_INITIAL_COUNT = 3;

type TranslationStatus = 'loading' | 'done' | 'error';

@Component({
    selector: 'app-movie-detail-overlay',
    imports: [CommonModule, ShareButtonComponent, FavoriteButtonComponent, DialogA11yDirective, SwipeToCloseDirective],
    standalone: true,
    templateUrl: './movie-detail-overlay.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['../overlay.shared.css', './movie-detail-overlay.component.css'],
})
export class MovieDetailOverlayComponent implements OnChanges, OnInit, OnDestroy {
    @Input() movie!: any;
    @Output() close = new EventEmitter<void>();
    @Output() selectActor = new EventEmitter<CastMember>();
    @Output() selectMovie = new EventEmitter<Movie>();
    genres: Genre[] = [];

    cast: CastMember[] = [];
    videos: any[] = [];
    trailerUrl: SafeResourceUrl | null = null;
    /** La vidéo n'est chargée (iframe) qu'après un clic sur « lecture ». */
    trailerPlaying = false;
    runtimeMinutes: number | null = null;
    streamingLinks: StreamingLink[] = [];
    streamingLinksLoaded = false;
    recommendations: Movie[] = [];
    recommendationsLoaded = false;
    reviews: MovieReview[] = [];
    reviewsLoaded = false;
    totalReviews = 0;
    showAllReviews = false;
    reviewSort: ReviewSort = 'default';
    readonly reviewSortOptions = REVIEW_SORT_OPTIONS;
    private sortedCache: { source: MovieReview[]; sort: ReviewSort; result: MovieReview[] } | null = null;
    private expandedReviewIds = new Set<string>();
    /** Traductions des avis, par id d'avis. */
    private translations = new Map<string, { status: TranslationStatus; text?: string }>();
    /** Avis traduits pour lesquels l'utilisateur a choisi d'afficher l'original. */
    private originalShownIds = new Set<string>();
    private translationSubscriptions = new Subscription();
    movixBaseUrl: string | null;
    webflixBaseUrl: string;
    private movixUrlSubscription?: Subscription;
    private webflixUrlSubscription?: Subscription;

    get areHiddenLinksUnlocked(): boolean {
        return hasEnhancedExperienceEnabled();
    }

    displayedOverview: string | null = null;
    overviewResolved = false;

    constructor(
        private apiCall: ApiCallService,
        private sanitizer: DomSanitizer,
        private movixUrl: MovixUrlService,
        private webflixUrl: WebflixUrlService,
    ) {
        this.movixBaseUrl = this.movixUrl.baseUrl;
        this.webflixBaseUrl = this.webflixUrl.baseUrl;
    }

    ngOnChanges(changes: SimpleChanges) {
        if (changes['movie'] && this.movie?.id) {
            this.videos = [];
            this.trailerUrl = null;
            this.trailerPlaying = false;
     this.resolveOverview();
            this.loadCast(this.movie.id);
            this.loadVideos(this.movie.id);
            this.loadRuntime(this.movie.id);
            this.loadStreamingLinks(this.movie.id);
     this.checkMoviezAvailability(this.movie.id);
            this.loadRecommendations(this.movie.id);
            this.loadReviews(this.movie.id);
            this.preventBodyScrollOnIOS();
        } else if (!this.movie) {
            this.restoreBodyScrollOnIOS();
            this.runtimeMinutes = null;
            this.videos = [];
            this.trailerUrl = null;
            this.streamingLinks = [];
            this.streamingLinksLoaded = false;
            this.recommendations = [];
            this.recommendationsLoaded = false;
            this.resetReviews();

            this.displayedOverview = null;
            this.overviewResolved = false;
        }
    }

    /** Liens Moviez, vides tant que la langue n'est pas confirmée disponible. */
    moviezFrUrl = '';
    moviezAltUrl = '';
    /** Langue du second bouton Moviez : VOSTFR, EN ou VO. */
    moviezAltLabel = '';

    private checkMoviezAvailability(movieId: number): void {
        this.moviezFrUrl = '';
 this.moviezAltUrl = '';
        this.moviezAltLabel = '';
        if (!this.areHiddenLinksUnlocked) return;

        this.apiCall.getMoviezMovieLanguages(movieId).subscribe(languages => {
     if (this.movie?.id !== movieId) return;

     const urlFor = (lang: string) => `https://api.moviez.ac/${movieId}?lang=${lang}&autoplay=1`;
     if (languages.includes('vf')) this.moviezFrUrl = urlFor('vf');

     const altLang = this.apiCall.pickMoviezAltLanguage(languages);
     if (altLang) {
  this.moviezAltUrl = urlFor(altLang);
  this.moviezAltLabel = altLang.toUpperCase();
     }
        });
    }

    private resolveOverview() {
        this.overviewResolved = false;
        const fromList = (this.movie?.overview ?? '').trim();
        if (fromList.length > 0) {
            this.displayedOverview = fromList;
            this.overviewResolved = true;
            return;
        }

        this.displayedOverview = null;
        this.apiCall.getMovieOverview(this.movie.id).subscribe((overview) => {
            this.displayedOverview = overview;
            this.overviewResolved = true;
        });
    }

    ngOnInit() {
        this.movixUrlSubscription = this.movixUrl.baseUrl$.subscribe(url => this.movixBaseUrl = url);
        this.webflixUrlSubscription = this.webflixUrl.baseUrl$.subscribe(url => this.webflixBaseUrl = url);
        this.apiCall.getMovieGenres().subscribe((response) => {
            this.genres = response.genres;
        });
    }

    ngOnDestroy(): void {
        this.movixUrlSubscription?.unsubscribe();
        this.webflixUrlSubscription?.unsubscribe();
        this.translationSubscriptions.unsubscribe();
        // Browser back/forward navigation removes the overlay through *ngIf
        // without calling closeOverlay(), so always restore page scrolling.
        this.restoreBodyScrollOnIOS();
    }

    closeOverlay() {
        this.restoreBodyScrollOnIOS();
        this.close.emit();
    }

    private isIOSPhone(): boolean {
        const userAgent = navigator.userAgent.toLowerCase();
        const isIOS = /iphone|ipad|ipod/.test(userAgent);
        const isPhone = window.innerWidth <= 768; // Phone screen size
        return isIOS && isPhone;
    }

    private preventBodyScrollOnIOS() {
        if (this.isIOSPhone()) {
            // Le body n'est plus passé en `position: fixed` : sous iOS cela décalait la page et laissait
     // une bande en bas de l'écran (l'overlay des séries ne le fait pas). La classe `no-scroll`
     // et `overscroll-behavior: contain` sur le panneau suffisent à bloquer le défilement.
            document.body.style.position = '';
        }
        // Always add the CSS class for general styling
        document.body.classList.add('no-scroll');
    }

    private restoreBodyScrollOnIOS() {
        if (this.isIOSPhone()) {
            // Restore body scrolling on iOS phones
            document.body.style.position = '';
        }
        // Always remove the CSS class
        document.body.classList.remove('no-scroll');
    }

    private loadCast(movieId: number) {
        this.apiCall.getMovieCredits(movieId).subscribe((response) => {
            this.cast = response.cast || [];
        });
    }

    private loadVideos(movieId: number) {
        this.apiCall.getMovieVideos(movieId, { originalLanguage: this.movie?.original_language }).subscribe(async (response) => {
            const videos = response.results || [];

            const isPlayable = (video: any) => video.site === 'YouTube' || video.site === 'Vimeo';
     const trailers = videos.filter((video: any) => video.type === 'Trailer' && isPlayable(video));
     // No official trailer: fall back to teasers rather than showing nothing.
     const trailerVideos = trailers.length > 0
         ? trailers
         : videos.filter((video: any) => video.type === 'Teaser' && isPlayable(video));
            
            // Get view counts for YouTube videos
            const videosWithViews = await Promise.all(trailerVideos.map(async (video: any) => {
                let viewCount = 0;
                
                if (video.site === 'YouTube') {
                    try {
                        const stats = await this.apiCall.getYouTubeVideoStats(video.key).toPromise();
                        if (stats && stats.items && stats.items.length > 0) {
                            viewCount = parseInt(stats.items[0].statistics.viewCount) || 0;
                        }
                    } catch (error) {
                        console.error('Error fetching YouTube stats:', error);
                        viewCount = 0;
                    }
                }
                
                return {
                    ...video,
                    viewCount
                };
            }));
            
            // Sort by view count (highest first), then by size
            this.videos = videosWithViews.sort((a, b) => {
                // Prioritize videos with view counts
                if (a.viewCount !== b.viewCount) {
                    return b.viewCount - a.viewCount; // Highest views first
                }
                // If view counts are equal (or both 0), sort by size
                return (b.size || 0) - (a.size || 0);
            });
            this.trailerUrl = this.createVideoUrl(this.videos[0]);
        });
    }

    private loadRuntime(movieId: number) {
        this.apiCall.getMovieDetails(movieId, { originalLanguage: this.movie?.original_language }).subscribe((response: MovieDetailsResponse) => {
            this.runtimeMinutes = response?.runtime ?? null;
        });
    }

    private loadStreamingLinks(movieId: number) {
        this.streamingLinksLoaded = false;
        this.apiCall.getStreamingLinksForTmdbMovie(movieId).subscribe((links) => {
            this.streamingLinks = links || [];
            this.streamingLinksLoaded = true;
        });
    }

    private loadRecommendations(movieId: number) {
        this.recommendations = [];
        this.recommendationsLoaded = false;
        this.apiCall.getMovieRecommendations(movieId).subscribe({
            next: (response) => {
                if (this.movie?.id !== movieId) return;

                const seenIds = new Set<number>([movieId]);
                this.recommendations = (response.results ?? [])
                    .filter(movie => {
                        if (movie.adult || !movie.poster_path || seenIds.has(movie.id)) return false;
                        seenIds.add(movie.id);
                        return true;
                    })
                    .slice(0, 12);
                this.recommendationsLoaded = true;
            },
            error: () => {
                if (this.movie?.id !== movieId) return;
                this.recommendations = [];
                this.recommendationsLoaded = true;
            },
        });
    }

    // ---------- Avis des utilisateurs ----------

    /** Langue de l'utilisateur (ISO 639-1), cible des traductions. */
    get userLanguage(): string {
        return this.apiCall.getUserLanguageCode();
    }

    private resetReviews() {
        this.reviews = [];
        this.reviewsLoaded = false;
        this.totalReviews = 0;
        this.showAllReviews = false;
        this.expandedReviewIds.clear();
        this.translations.clear();
        this.originalShownIds.clear();
        this.translationSubscriptions.unsubscribe();
        this.translationSubscriptions = new Subscription();
    }

    private loadReviews(movieId: number) {
        this.resetReviews();
        this.apiCall.getAllMovieReviews(movieId, this.movie?.original_language).subscribe({
            next: (reviews) => {
                if (this.movie?.id !== movieId) return;
                this.reviews = reviews.filter((review) => review.content?.trim());
                this.totalReviews = this.reviews.length;
                this.reviewsLoaded = true;
                this.translateVisibleReviews();
            },
            error: () => {
                if (this.movie?.id !== movieId) return;
                this.reviews = [];
                this.reviewsLoaded = true;
            },
        });
    }

    /** Avis triés selon `reviewSort` (résultat mis en cache tant que la liste et l'ordre ne changent pas). */
    get sortedReviews(): MovieReview[] {
        if (this.reviewSort === 'default') return this.reviews;
        const cache = this.sortedCache;
        if (cache && cache.source === this.reviews && cache.sort === this.reviewSort)
            return cache.result;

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
                    if (ratingA !== ratingB)
                        return this.reviewSort === 'best' ? ratingB - ratingA : ratingA - ratingB;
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

    setReviewSort(value: string) {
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

    toggleAllReviews() {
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
    private translateVisibleReviews() {
        for (const review of this.visibleReviews) {
            if (this.needsTranslation(review) && !this.translations.has(review.id)) {
                this.requestTranslation(review);
            }
        }
    }

    private requestTranslation(review: MovieReview) {
        const movieId = this.movie?.id;
        this.translations.set(review.id, { status: 'loading' });
        this.translationSubscriptions.add(
            this.apiCall
                .translateText(review.content.trim(), review.iso_639_1!, this.userLanguage)
                .subscribe({
                    next: (text) => {
                        if (this.movie?.id !== movieId) return;
                        this.translations.set(review.id, { status: 'done', text });
                    },
                    error: () => {
                        if (this.movie?.id !== movieId) return;
                        this.translations.set(review.id, { status: 'error' });
                    },
                }),
        );
    }

    retryTranslation(review: MovieReview) {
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
    toggleOriginal(review: MovieReview) {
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

    toggleReview(review: MovieReview) {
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

    private readonly reviewRenderer = inject(ReviewRendererService);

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
    getReviewLabels(): ReviewLabels {
        return REVIEW_LABELS[this.userLanguage] ?? REVIEW_LABELS['en'];
    }

    getRecommendationsLabel(): string {
        const lang = (typeof navigator !== 'undefined' && navigator.language)
            ? navigator.language.split('-')[0].toLowerCase()
            : 'en';
        const labels: Record<string, string> = {
            fr: 'Films similaires', en: 'Similar movies', es: 'Películas similares',
            de: 'Ähnliche Filme', it: 'Film simili', pt: 'Filmes semelhantes',
            nl: 'Vergelijkbare films',
        };
        return labels[lang] ?? labels['en'];
    }

    getReleaseYear(releaseDate: string | null | undefined): string {
        return releaseDate?.slice(0, 4) || '—';
    }

    getNoStreamingFoundMessage(): string {
        const lang = (typeof navigator !== 'undefined' && navigator.language)
            ? navigator.language.split('-')[0].toLowerCase()
            : 'en';

        const messages: Record<string, string> = {
            fr: 'Aucun service de streaming trouvé pour ce film',
            en: 'No streaming service found for this title',
            es: 'No se encontró ningún servicio de streaming para este título',
            de: 'Kein Streaming-Dienst für diesen Titel gefunden',
            it: 'Nessun servizio di streaming trovato per questo titolo',
            pt: 'Nenhum serviço de streaming encontrado para este título',
            nl: 'Geen streamingdienst gevonden voor deze titel',
        };

        return messages[lang] ?? messages['en'];
    }

    getOverviewLabel(): string {
        const lang = (typeof navigator !== 'undefined' && navigator.language)
            ? navigator.language.split('-')[0].toLowerCase()
            : 'en';

        const labels: Record<string, string> = {
            fr: 'Résumé',
            en: 'Overview',
            es: 'Resumen',
            de: 'Übersicht',
            it: 'Trama',
            pt: 'Sinopse',
            nl: 'Overzicht',
        };

        return labels[lang] ?? labels['en'];
    }

    getNoOverviewMessage(): string {
        const lang = (typeof navigator !== 'undefined' && navigator.language)
            ? navigator.language.split('-')[0].toLowerCase()
            : 'en';

        const messages: Record<string, string> = {
            fr: 'Aucun résumé disponible',
            en: 'No overview available',
            es: 'No hay resumen disponible',
            de: 'Keine Übersicht verfügbar',
            it: 'Nessuna trama disponibile',
            pt: 'Nenhuma sinopse disponível',
            nl: 'Geen overzicht beschikbaar',
        };

        return messages[lang] ?? messages['en'];
    }

    formatRuntime(minutes: number | null | undefined): string {
        if (!minutes || minutes <= 0) return '—';
        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;
        if (hours <= 0) return `${minutes} min`;
        const paddedMinutes = remaining.toString().padStart(2, '0');
        return `${hours}h ${paddedMinutes}min`;
    }

    getGenreNames(ids: number[], genres: Genre[]): string {
        if (!ids || !genres) return '—';
        return genres
            .filter(g => ids.includes(g.id))
            .map(g => g.name)
            .join(', ') || '—';
    }

    /** Noms des genres du film, pour les afficher en pastilles. */
    get genreList(): string[] {
        const ids: number[] = this.movie?.genre_ids ?? [];
        return (this.genres ?? []).filter(genre => ids.includes(genre.id)).map(genre => genre.name);
    }

    private createVideoUrl(video: any): SafeResourceUrl | null {
        if (!video) return null;
        let url = '';
        if (video.site === 'YouTube') {
            url = `https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`;
        } else if (video.site === 'Vimeo') {
            url = `https://player.vimeo.com/video/${video.key}?autoplay=1`;
        }
        return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
    }
}
