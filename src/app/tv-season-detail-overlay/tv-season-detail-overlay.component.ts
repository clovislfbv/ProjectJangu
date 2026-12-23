import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { from, Subscription } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';
import { ApiCallService, CastMember, TvEpisode, TvSeasonDetails, TvSeasonSummary } from '../api-call.service';
import { DialogA11yDirective } from '../dialog-a11y.directive';
import { hasEnhancedExperienceEnabled } from '../user-preferences';

type MoviezLang = 'fr' | 'vo';

/** Nombre maximal de vérifications Moviez lancées en parallèle. */
const MOVIEZ_CHECK_CONCURRENCY = 4;

@Component({
    selector: 'app-tv-season-detail-overlay',
    standalone: true,
    imports: [CommonModule, DialogA11yDirective],
    templateUrl: './tv-season-detail-overlay.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['../overlay.shared.css', './tv-season-detail-overlay.component.css'],
})
export class TvSeasonDetailOverlayComponent implements OnChanges, OnDestroy {
    @Input() tvId!: number;
    @Input() showName = '';
    @Input() season!: TvSeasonSummary;
    @Input() seriesCastIds: number[] = [];
    @Output() close = new EventEmitter<void>();
    @Output() selectActor = new EventEmitter<CastMember>();

    details: TvSeasonDetails | null = null;
    isLoading = true;
    loadError = false;
    /** Disponibilité Moviez par épisode, clé `${numéro}-${langue}`. */
    moviezAvailable: Record<string, boolean> = {};
    private moviezSubscription?: Subscription;

    get areHiddenLinksUnlocked(): boolean {
 return hasEnhancedExperienceEnabled();
    }

    constructor(private api: ApiCallService) {}

    moviezEpisodeUrl(episode: TvEpisode, lang: MoviezLang): string {
        const base = `https://api.moviez.ac/serie/${this.tvId}/${this.season.season_number}/${episode.episode_number}`;
        return lang === 'vo' ? `${base}?lang=vo&autoplay=1&next=1` : `${base}?lang=vf&autoplay=1&next=1`;
    }

    isMoviezAvailable(episode: TvEpisode, lang: MoviezLang): boolean {
        return this.moviezAvailable[`${episode.episode_number}-${lang}`] === true;
    }

    private checkMoviezEpisodes(details: TvSeasonDetails): void {
        this.moviezSubscription?.unsubscribe();
        this.moviezAvailable = {};
        if (!this.areHiddenLinksUnlocked) return;

 const checks = details.episodes.flatMap(episode =>
     (['fr', 'vo'] as MoviezLang[]).map(lang => ({ episode, lang })),
        );
        this.moviezSubscription = from(checks).pipe(
     mergeMap(({ episode, lang }) =>
         this.api.checkMoviezAvailability(this.moviezEpisodeUrl(episode, lang)).pipe(
      map(available => ({ key: `${episode.episode_number}-${lang}`, available })),
  ),
  MOVIEZ_CHECK_CONCURRENCY,
     ),
        ).subscribe(({ key, available }) => {
     this.moviezAvailable = { ...this.moviezAvailable, [key]: available };
        });
    }

    ngOnDestroy(): void {
        this.moviezSubscription?.unsubscribe();
    }

    ngOnChanges(changes: SimpleChanges): void {
        if ((!changes['season'] && !changes['tvId']) || !this.tvId || this.season?.season_number == null) return;
        this.details = null;
        this.isLoading = true;
        this.loadError = false;
        this.api.getTvSeasonDetails(this.tvId, this.season.season_number).subscribe({
            next: details => {
  this.details = details;
         this.isLoading = false;
         this.checkMoviezEpisodes(details);
     },
            error: () => { this.loadError = true; this.isLoading = false; },
        });
    }

    episodeOnlyActors(episode: TvEpisode): CastMember[] {
        const regularCast = new Set(this.seriesCastIds);
        return (episode.guest_stars ?? [])
            .filter(actor => !regularCast.has(actor.id))
            .filter((actor, index, all) => all.findIndex(item => item.id === actor.id) === index);
    }
}