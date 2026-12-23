import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { EMPTY, from, Subscription } from 'rxjs';
import { map, mergeMap, switchMap } from 'rxjs/operators';
import { ApiCallService, CastMember, TvEpisode, TvSeasonDetails, TvSeasonSummary } from '../api-call.service';
import { DialogA11yDirective } from '../dialog-a11y.directive';
import { SwipeToCloseDirective } from '../swipe-to-close.directive';
import { hasEnhancedExperienceEnabled } from '../user-preferences';

/** Nombre maximal de vérifications Moviez lancées en parallèle. */
const MOVIEZ_CHECK_CONCURRENCY = 4;

@Component({
    selector: 'app-tv-season-detail-overlay',
    standalone: true,
    imports: [CommonModule, DialogA11yDirective, SwipeToCloseDirective],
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
    /** Disponibilité Moviez par numéro d'épisode. */
    moviezAvailable: Record<number, boolean> = {};
    /** Langues Moviez de la série : VF, et langue du second bouton (vostfr, en ou vo). */
    moviezHasVf = false;
    moviezAltLang?: string;
    private moviezSubscription?: Subscription;

    get areHiddenLinksUnlocked(): boolean {
 return hasEnhancedExperienceEnabled();
    }

    constructor(private api: ApiCallService) {}

    moviezEpisodeUrl(episode: TvEpisode, lang: string): string {
        return `https://api.moviez.ac/serie/${this.tvId}/${this.season.season_number}/${episode.episode_number}?lang=${lang}&autoplay=1&next=1`;
    }

    isMoviezAvailable(episode: TvEpisode): boolean {
        return this.moviezAvailable[episode.episode_number] === true;
    }

    private checkMoviezEpisodes(details: TvSeasonDetails): void {
        this.moviezSubscription?.unsubscribe();
        this.moviezAvailable = {};
        this.moviezHasVf = false;
        this.moviezAltLang = undefined;
        if (!this.areHiddenLinksUnlocked) return;

 this.moviezSubscription = this.api.getMoviezSeriesLanguages(this.tvId).pipe(
            switchMap(languages => {
         this.moviezHasVf = languages.includes('vf');
         this.moviezAltLang = this.api.pickMoviezAltLanguage(languages);
  const checkedLang = this.moviezHasVf ? 'vf' : this.moviezAltLang;
  if (!checkedLang) return EMPTY;

         // La page répond 404 si l'épisode n'existe pas, quelle que soit la langue.
         return from(details.episodes).pipe(
      mergeMap(episode =>
   this.api.checkMoviezAvailability(this.moviezEpisodeUrl(episode, checkedLang)).pipe(
       map(available => ({ episodeNumber: episode.episode_number, available })),
          ),
          MOVIEZ_CHECK_CONCURRENCY,
      ),
  );
     }),
        ).subscribe(({ episodeNumber, available }) => {
     this.moviezAvailable = { ...this.moviezAvailable, [episodeNumber]: available };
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