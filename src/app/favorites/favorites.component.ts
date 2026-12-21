import { Component, EventEmitter, Output, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { FavoriteItem, FavoriteType, FavoritesService } from '../favorites.service';

interface FavoriteSection {
    type: FavoriteType;
    label: string;
    items: FavoriteItem[];
}

const SECTIONS: { type: FavoriteType; label: string }[] = [
    { type: 'movie', label: 'Films' },
    { type: 'tv', label: 'Séries' },
    { type: 'actor', label: 'Acteurs' },
];

/** Minuscules et sans accents : « eleve » retrouve « Élève », « AMELIE » retrouve « Amélie ». */
function normalize(text: string): string {
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
 .trim();
}

@Component({
    selector: 'app-favorites',
    standalone: true,
    templateUrl: './favorites.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './favorites.component.css',
})
export class FavoritesComponent {
    /** Émis quand l'utilisateur clique sur un favori pour ouvrir sa fiche. */
    @Output() open = new EventEmitter<FavoriteItem>();

    /** Texte saisi dans la recherche : ne filtre que les favoris, jamais le catalogue. */
    readonly query = signal('');

    readonly sections = computed<FavoriteSection[]>(() => {
        // Chaque mot saisi doit se trouver dans le titre (dans n'importe quel ordre).
        const words = normalize(this.query()).split(/\s+/).filter(Boolean);
        return SECTIONS.map((section) => ({
     ...section,
     items: this.favorites
         .items()
  .filter((item) => item.type === section.type)
  .filter((item) => {
      const title = normalize(item.title);
      return words.every((word) => title.includes(word));
  }),
 })).filter((section) => section.items.length > 0);
    });

    constructor(readonly favorites: FavoritesService) {}

    isSearching(): boolean {
 return this.query().trim().length > 0;
    }

    clearSearch(input?: HTMLInputElement): void {
        this.query.set('');
        if (input) {
     input.value = '';
            input.focus();
        }
    }

    imageUrl(item: FavoriteItem): string {
        if (item.imagePath) return `https://image.tmdb.org/t/p/w342${item.imagePath}`;
 return item.type === 'actor' ? '/assets/placeholder-profile.png' : '/assets/placeholder-poster.png';
    }

    remove(item: FavoriteItem): void {
        this.favorites.remove(item.type, item.id);
    }
}
