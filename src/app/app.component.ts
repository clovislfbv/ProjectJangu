import { Component, ElementRef, HostListener, NgZone, OnDestroy, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { MovieListComponent, MovieListView } from './movie-list/movie-list.component';
import { SearchBarComponent } from './search-bar/search-bar.component';
import { ENHANCED_EXPERIENCE_STORAGE_KEY, hasEnhancedExperienceEnabled } from './user-preferences';
import { FeedbackComponent } from './feedback/feedback.component';
import { FavoritesComponent } from './favorites/favorites.component';
import { PullToRefreshComponent } from './pull-to-refresh/pull-to-refresh.component';
import { MovixUrlService } from './movix-url';
import { WebflixUrlService } from './webflix-url';

type CatalogMenuItemId =
    | 'now-playing'
    | 'popular-movies'
    | 'upcoming-movies'
    | 'popular-tv'
    | 'recent-episodes-tv'
    | 'on-the-air-tv';

type MenuItemId = CatalogMenuItemId | 'favorites' | 'feedback';

const DEFAULT_CATALOG_ITEM: CatalogMenuItemId = 'now-playing';

/** Vue de la liste correspondant à chaque entrée du menu. Les clés sont aussi les valeurs de `?list=`. */
const CATALOG_VIEWS: Record<CatalogMenuItemId, MovieListView> = {
    'now-playing': 'now-playing',
    'popular-movies': 'popular',
    'upcoming-movies': 'upcoming',
    'popular-tv': 'popular-tv',
    'recent-episodes-tv': 'recent-episodes-tv',
    'on-the-air-tv': 'on-the-air-tv',
};

/** Liste demandée par l'URL ; « À l'affiche » si elle est absente ou inconnue. */
function catalogItemFromUrl(params: ParamMap): CatalogMenuItemId {
    const id = params.get('list');
    return id && Object.hasOwn(CATALOG_VIEWS, id) ? (id as CatalogMenuItemId) : DEFAULT_CATALOG_ITEM;
}

function mediaTypeOf(id: CatalogMenuItemId): 'movie' | 'tv' {
    return id.endsWith('-tv') ? 'tv' : 'movie';
}

interface MenuItem {
    id: MenuItemId;
    icon: string;
    label: string;
    /** Précision affichée sous l'intitulé (facultative). */
    hint?: string;
    /** Intitulé court pour la barre de navigation ordinateur (facultatif). */
    shortLabel?: string;
}

interface MenuSection {
    id: string;
    title: string;
    /** Barre ordinateur : rubrique en menu déroulant, ou entrées affichées directement. */
    desktop: 'dropdown' | 'links';
    items: MenuItem[];
}

/**
 * Contenu de la navigation, regroupé par rubrique. L'ordre ici est l'ordre d'affichage.
 * Sert à la fois au menu burger (téléphone, tablette) et à la barre de navigation (ordinateur).
 */
export const MENU_SECTIONS: MenuSection[] = [
    {
        id: 'movies',
        title: 'Films',
        desktop: 'dropdown',
        items: [
            { id: 'now-playing', icon: '🎬', label: "À l'affiche" },
            { id: 'popular-movies', icon: '🔥', label: 'Populaires' },
            { id: 'upcoming-movies', icon: '🍿', label: 'Bientôt au cinéma' },
        ],
    },
    {
        id: 'tv',
        title: 'Séries',
        desktop: 'dropdown',
        items: [
            { id: 'popular-tv', icon: '📺', label: 'Populaires' },
            { id: 'recent-episodes-tv', icon: '🆕', label: 'Nouveaux épisodes', hint: '7 derniers jours' },
            { id: 'on-the-air-tv', icon: '📅', label: 'Épisodes à venir', hint: '7 prochains jours' },
        ],
    },
    {
        id: 'personal',
        title: 'Mon espace',
        desktop: 'links',
        items: [
            { id: 'favorites', icon: '❤️', label: 'Mes favoris', shortLabel: 'Favoris' },
            { id: 'feedback', icon: '💬', label: 'Donner un avis', shortLabel: 'Avis' },
        ],
    },
];

@Component({
    selector: 'app-root',
    standalone: true,
    imports: [MovieListComponent, SearchBarComponent, FeedbackComponent, FavoritesComponent, PullToRefreshComponent],
    templateUrl: './app.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnDestroy {
    title = 'ProjectJangu';
    isMenuOpen = false;
    activeMediaType: 'movie' | 'tv' = 'movie';
    areHiddenLinksUnlocked = hasEnhancedExperienceEnabled();
    activeView: 'catalog' | 'feedback' | 'favorites' = 'catalog';
    readonly menuSections = MENU_SECTIONS;
    /** Dernière liste du catalogue choisie dans le menu (reste surlignée au retour des favoris). */
    private activeCatalogItem: CatalogMenuItemId = DEFAULT_CATALOG_ITEM;
    /** Première liste à charger : celle de l'URL, pour rester dessus après une actualisation. */
    readonly initialListView: MovieListView;
    /** Rubrique dont le menu déroulant est ouvert dans la barre ordinateur. */
    openNavSection: string | null = null;

    private observedHeader?: HTMLElement;
    @ViewChild(MovieListComponent) private movieList?: MovieListComponent;
    private headerObserver?: ResizeObserver;
    private readonly viewSubscription: Subscription;
    private overlayOpen = false;
    private viewWhenOverlayOpened: 'catalog' | 'feedback' | 'favorites' = 'catalog';
    private scrollBeforeOverlay = 0;
    private readonly scrollPositions: Partial<Record<'catalog' | 'feedback' | 'favorites', number>> = {};

    constructor(
        private elementRef: ElementRef<HTMLElement>,
 private route: ActivatedRoute,
        private router: Router,
 zone: NgZone,
        movixUrl: MovixUrlService,
               webflixUrl: WebflixUrlService,
        location: Location,
    ) {
 // Lue directement dans l'adresse : le routeur ne la fournit qu'après le premier affichage,
        // ce qui chargerait « À l'affiche » pour rien avant la bonne liste.
        this.activeCatalogItem = catalogItemFromUrl(this.router.parseUrl(location.path()).queryParamMap);
        this.activeMediaType = mediaTypeOf(this.activeCatalogItem);
        this.initialListView = CATALOG_VIEWS[this.activeCatalogItem];

        // La page « Mes favoris » vit dans l'URL (`?view=favorites`), comme les fiches : le bouton
 // retour, la fermeture d'une fiche et l'actualisation de la page (pull to refresh)
        // retombent ainsi toujours sur les favoris.

        // Mémorise la position de défilement hors de la zone Angular : pas de détection de
        // changements à chaque évènement de défilement.
        zone.runOutsideAngular(() => window.addEventListener('scroll', this.rememberScroll, { passive: true }));

        this.viewSubscription = this.route.queryParamMap.subscribe((params) => {
     this.trackOverlay(params);
     this.syncListWithUrl(params);
     if (params.get('view') === 'favorites') {
         this.switchView('favorites', true);
     } else if (this.activeView === 'favorites') {
  this.switchView('catalog', true);
     }
        });

        movixUrl.checkOfficialUrl();
        webflixUrl.checkOfficialUrl();
    }

    /**
     * L'en-tête est fixe : sa hauteur change (filtres ouverts, page « avis » sans recherche,
     * encoche en PWA, barre de navigation ordinateur). On la mesure et on la publie dans
     * `--header-height`, que le CSS utilise pour décaler le contenu. Les valeurs en pixels du CSS
     * ne servent plus que de secours.
     *
     * Angular appelle ce setter à chaque fois que l'élément de l'en-tête change : au premier
     * affichage, mais aussi quand l'en-tête est recréé (mise à jour à chaud du serveur de dev).
     * Sans cela, on continuait de mesurer l'ancien en-tête, retiré de la page : sa hauteur valait
     * 0 px et tout le contenu passait sous l'en-tête.
     */
    @ViewChild('appHeader')
    private set appHeader(ref: ElementRef<HTMLElement> | undefined) {
        this.observeHeader(ref?.nativeElement);
    }

    private observeHeader(header: HTMLElement | undefined): void {
        if (header === this.observedHeader) return;
        this.headerObserver?.disconnect();
        this.observedHeader = header;
        if (!header || typeof ResizeObserver === 'undefined') return;

        const host = this.elementRef.nativeElement;
        const publishHeight = () => {
            // En-tête retiré de la page, ou pas encore affiché : on garde la dernière bonne valeur.
            if (!header.isConnected) return;
            const height = Math.ceil(header.getBoundingClientRect().height);
            if (height > 0) host.style.setProperty('--header-height', `${height}px`);
        };
        publishHeight();
        this.headerObserver = new ResizeObserver(publishHeight);
        // « border-box » : suit aussi les changements de marges intérieures de l'en-tête
        // (changement de breakpoint, rotation), pas seulement ceux de son contenu.
        this.headerObserver.observe(header, { box: 'border-box' });
        // La police du titre peut modifier la hauteur après le premier affichage.
        document.fonts?.ready.then(publishHeight);
    }

    ngOnDestroy(): void {
        this.headerObserver?.disconnect();
        this.viewSubscription.unsubscribe();
        window.removeEventListener('scroll', this.rememberScroll);
    }

    toggleMenu(): void {
        this.isMenuOpen = !this.isMenuOpen;
    }

    closeMenu(): void {
        this.isMenuOpen = false;
    }

    /** Ouvre ou ferme un menu déroulant de la barre ordinateur (un seul ouvert à la fois). */
    toggleNavSection(id: string): void {
        this.openNavSection = this.openNavSection === id ? null : id;
    }

    closeNavSection(): void {
        this.openNavSection = null;
    }

    /** Rubrique contenant la page affichée : son bouton est surligné dans la barre. */
    isSectionActive(section: MenuSection): boolean {
        return section.items.some((item) => item.id === this.activeMenuItem);
    }

    /**
     * Navigation au clavier : le menu déroulant se ferme quand le focus en sort (Tab).
     * Un clic ne donne pas toujours le focus (Safari) : ce cas est géré par `pointerdown`.
     */
    onNavGroupFocusOut(event: FocusEvent): void {
        const group = event.currentTarget as HTMLElement;
        const next = event.relatedTarget;
        if (next instanceof Node && !group.contains(next)) this.closeNavSection();
    }

    @HostListener('document:pointerdown', ['$event'])
    closeMenuWhenClickingOutside(event: PointerEvent): void {
        const target = event.target;
        if (!(target instanceof Node)) return;
        const host = this.elementRef.nativeElement;

        if (this.isMenuOpen) {
            const clickedBurgerButton = host.querySelector('.burger-button')?.contains(target);
            const clickedMenu = host.querySelector('.burger-menu')?.contains(target);
            if (!clickedBurgerButton && !clickedMenu) this.closeMenu();
        }
        // Un clic dans la barre (autre rubrique, entrée) est géré par le bouton lui-même.
        if (this.openNavSection && !host.querySelector('.desktop-nav')?.contains(target)) {
            this.closeNavSection();
        }
    }

    @HostListener('document:keydown.escape')
    closeMenuWithEscape(): void {
        if (this.openNavSection) {
            // Le focus revient sur le bouton de la rubrique, sinon il serait perdu dans la page.
            const trigger = this.elementRef.nativeElement.querySelector<HTMLElement>(`#nav-trigger-${this.openNavSection}`);
            this.closeNavSection();
            trigger?.focus();
        }
        this.closeMenu();
    }

    @HostListener('window:resize')
    @HostListener('window:orientationchange')
    closeMenuWhenViewportChanges(): void {
        this.closeMenu();
        this.closeNavSection();
    }

    /** Entrée du menu correspondant à la page affichée. */
    get activeMenuItem(): MenuItemId {
        return this.activeView === 'catalog' ? this.activeCatalogItem : this.activeView;
    }

    selectMenuItem(id: MenuItemId): void {
        this.closeNavSection();
        if (id === 'favorites') return this.showFavorites();
        if (id === 'feedback') return this.showFeedback();

        this.activeCatalogItem = id;
        this.selectMediaType(mediaTypeOf(id));
        this.loadList(id);
        this.closeMenu();
    }

    private loadList(id: CatalogMenuItemId): void {
        const list = this.movieList;
        switch (id) {
     case 'now-playing':
         return list?.showNowPlayingMovies();
     case 'popular-movies':
         return list?.showPopularMovies();
     case 'upcoming-movies':
  return list?.showUpcomingMovies();
     case 'popular-tv':
  return list?.showPopularTvShows();
     case 'recent-episodes-tv':
         return list?.showRecentEpisodesTvShows();
     case 'on-the-air-tv':
         return list?.showOnTheAirTvShows();
        }
    }

    /** Boutons précédent / suivant du navigateur : affiche la liste indiquée par l'URL. */
    private syncListWithUrl(params: ParamMap): void {
        // Avant la fin de la première navigation, la liste vient déjà de l'URL (voir le constructeur).
        if (!this.router.navigated) return;

 const id = catalogItemFromUrl(params);
        if (id === this.activeCatalogItem) return;
        this.activeCatalogItem = id;
        this.activeMediaType = mediaTypeOf(id);
        this.loadList(id);
    }

    selectMediaType(type: 'movie' | 'tv'): void {
        this.activeMediaType = type;
        this.setView('catalog');
    }

    showFeedback(): void {
        this.setView('feedback');
        this.closeMenu();
    }

    showFavorites(): void {
 this.setView('favorites');
        this.closeMenu();
    }

    showCatalog(): void {
        this.setView('catalog');
    }

    /**
     * Change de page et garde l'URL cohérente, pour retrouver le même écran après une actualisation :
     * `view=favorites` pour les favoris, `list=…` pour la liste du catalogue (absent pour
     * « À l'affiche »). Un paramètre périmé resterait sinon dans l'URL (`queryParamsHandling: 'merge'`).
     */
    private setView(view: 'catalog' | 'feedback' | 'favorites'): void {
        this.switchView(view);
 this.scrollToTop();

        const urlView = view === 'favorites' ? 'favorites' : null;
        const urlList = this.activeCatalogItem === DEFAULT_CATALOG_ITEM ? null : this.activeCatalogItem;
        const current = this.route.snapshot.queryParamMap;
 const sameView = current.get('view') === urlView;
        if (sameView && current.get('list') === urlList) return;

 // Les fiches ouvertes appartiennent à la page quittée : on les ferme avec elle.
 const queryParams: Record<string, string | null> = { view: urlView, list: urlList };
        if (urlView) Object.assign(queryParams, { movie: null, tv: null, actor: null, season: null });
        void this.router.navigate([], {
     relativeTo: this.route,
     queryParams,
     queryParamsHandling: 'merge',
            // D'une liste à l'autre, le bouton retour garde son comportement : pas d'étape en plus.
     replaceUrl: sameView,
        });
    }

    private rememberScroll = (): void => {
        // Pendant qu'une fiche est ouverte (ou qu'un saut de page vient de se produire), on garde
        // la dernière position connue de la page du dessous.
        if (this.overlayOpen || document.body.classList.contains('no-scroll') || document.querySelector('[role="dialog"]')) return;
 this.scrollBeforeOverlay = this.getScrollTop();
    };

    /**
     * Les fiches (film, série, acteur) sont ouvertes par l'URL. À leur fermeture (bouton retour du
     * navigateur ou croix), si la page est remontée en haut au lieu de rester où elle était, on
     * rétablit la position d'avant l'ouverture.
     */
    private trackOverlay(params: ParamMap): void {
        const isOpen = ['movie', 'tv', 'actor'].some((key) => params.has(key));
        const wasOpen = this.overlayOpen;
 this.overlayOpen = isOpen;

        if (isOpen && !wasOpen) {
     this.viewWhenOverlayOpened = this.activeView;
        } else if (wasOpen && !isOpen) {
     const target = this.scrollBeforeOverlay;
     const view = this.viewWhenOverlayOpened;
            // Après l'affichage de la page : la fiche est retirée pendant la détection de changements.
            setTimeout(() => {
  if (this.activeView === view && this.getScrollTop() < target - 2) this.setScrollTop(target);
     });
 }
    }

    /**
     * Affiche une autre page. `restoreScroll` rétablit la position qu'elle avait : réservé aux
     * boutons précédent / suivant du navigateur. Un choix dans le menu repart du haut (voir `setView`).
     */
    private switchView(view: 'catalog' | 'feedback' | 'favorites', restoreScroll = false): void {
 if (this.activeView === view) return;

 this.scrollPositions[this.activeView] = this.getScrollTop();
 this.activeView = view;
        if (!restoreScroll) return;

        const target = this.scrollPositions[view] ?? 0;
        // On attend que la nouvelle page soit affichée avant de rétablir la position.
 setTimeout(() => this.setScrollTop(target));
    }

    /** Changement d'écran (y compris d'une liste à l'autre, dans la même page) : on repart du haut. */
    private scrollToTop(): void {
 this.scrollBeforeOverlay = 0;
        this.setScrollTop(0);
 // À nouveau une fois le nouvel écran affiché, sa hauteur pouvant être différente.
 setTimeout(() => this.setScrollTop(0));
    }

    // Selon la mise en page, le défilement porte sur la fenêtre, <html> ou <body> : on gère les trois.
    private getScrollTop(): number {
 return window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    }

    private setScrollTop(top: number): void {
        const options = { top, left: 0, behavior: 'instant' } as ScrollToOptions;
        window.scrollTo(options);
        document.documentElement.scrollTo?.(options);
        document.body.scrollTo?.(options);
    }

    handleFeedbackSubmission(unlockHiddenLinks: boolean): void {
        if (!unlockHiddenLinks) return;

        localStorage.setItem(ENHANCED_EXPERIENCE_STORAGE_KEY, 'true');
        this.areHiddenLinksUnlocked = true;
    }
}
