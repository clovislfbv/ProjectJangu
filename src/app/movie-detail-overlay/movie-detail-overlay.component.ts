import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ApiCallService, CastMember, Movie, MovieDetailsResponse, StreamingLink } from '../api-call.service';
import { Genre } from '../api-call.service';
import { ShareButtonComponent } from '../share-button/share-button.component';
import { MovixUrlService } from '../movix-url';
import { WebflixUrlService } from '../webflix-url';
import { hasEnhancedExperienceEnabled } from '../user-preferences';
import { Subscription } from 'rxjs';
import { DialogA11yDirective } from '../dialog-a11y.directive';

@Component({
    selector: 'app-movie-detail-overlay',
    imports: [CommonModule, ShareButtonComponent, DialogA11yDirective],
    standalone: true,
    templateUrl: './movie-detail-overlay.component.html',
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

            this.displayedOverview = null;
            this.overviewResolved = false;
        }
    }

    moviezFrUrl = '';
    moviezEnUrl = '';
    moviezFrAvailable = false;
    moviezEnAvailable = false;

    private checkMoviezAvailability(movieId: number): void {
 this.moviezFrAvailable = false;
 this.moviezEnAvailable = false;
        if (!this.areHiddenLinksUnlocked) return;

        this.moviezFrUrl = `https://api.moviez.ac/${movieId}?lang=vf`;
        this.moviezEnUrl = `https://api.moviez.ac/${movieId}?lang=en`;
        this.apiCall.checkMoviezAvailability(this.moviezFrUrl).subscribe(available => {
     if (this.movie?.id === movieId) this.moviezFrAvailable = available;
 });
 this.apiCall.checkMoviezAvailability(this.moviezEnUrl).subscribe(available => {
     if (this.movie?.id === movieId) this.moviezEnAvailable = available;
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
