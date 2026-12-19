import { Component, EventEmitter, Output, computed } from '@angular/core';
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

@Component({
    selector: 'app-favorites',
    standalone: true,
    templateUrl: './favorites.component.html',
    styleUrl: './favorites.component.css',
})
export class FavoritesComponent {
    /** Émis quand l'utilisateur clique sur un favori pour ouvrir sa fiche. */
    @Output() open = new EventEmitter<FavoriteItem>();

    readonly sections = computed<FavoriteSection[]>(() =>
        SECTIONS.map((section) => ({
     ...section,
            items: this.favorites.items().filter((item) => item.type === section.type),
 })).filter((section) => section.items.length > 0),
    );

    constructor(readonly favorites: FavoritesService) {}

    imageUrl(item: FavoriteItem): string {
        if (item.imagePath) return `https://image.tmdb.org/t/p/w342${item.imagePath}`;
        return item.type === 'actor' ? '/assets/placeholder-profile.png' : '/assets/placeholder-poster.png';
    }

    remove(item: FavoriteItem): void {
 this.favorites.remove(item.type, item.id);
    }
}
