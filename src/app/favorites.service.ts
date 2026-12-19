import { Injectable, signal } from '@angular/core';

export type FavoriteType = 'movie' | 'tv' | 'actor';

export interface FavoriteItem {
    type: FavoriteType;
    id: number;
    /** Titre du film / de la série, ou nom de l'acteur (affiché sur la page des favoris). */
    title: string;
    /** Chemin TMDB de l'affiche (film, série) ou de la photo (acteur). */
    imagePath: string | null;
    /** Date d'ajout (ms) : les favoris les plus récents sont affichés en premier. */
    addedAt: number;
}

export const FAVORITES_STORAGE_KEY = 'projectJanguFavorites';

const FAVORITE_TYPES: readonly FavoriteType[] = ['movie', 'tv', 'actor'];

/**
 * Favoris de l'utilisateur, conservés uniquement dans le localStorage de son navigateur.
 * Les données lues sont validées : un contenu corrompu ou modifié à la main est ignoré.
 */
@Injectable({ providedIn: 'root' })
export class FavoritesService {
    private readonly itemsSignal = signal<FavoriteItem[]>(this.load());

    /** Liste des favoris, du plus récent au plus ancien. */
    readonly items = this.itemsSignal.asReadonly();

    constructor() {
        // Synchronise les onglets ouverts en même temps.
 if (typeof window !== 'undefined') {
     window.addEventListener('storage', (event) => {
         if (event.key === null || event.key === FAVORITES_STORAGE_KEY) {
      this.itemsSignal.set(this.load());
  }
     });
        }
    }

    isFavorite(type: FavoriteType, id: number): boolean {
        return this.itemsSignal().some((item) => item.type === type && item.id === id);
    }

    /** Ajoute ou retire le favori. Renvoie `true` s'il est désormais en favoris. */
    toggle(item: Omit<FavoriteItem, 'addedAt'>): boolean {
        if (this.isFavorite(item.type, item.id)) {
     this.remove(item.type, item.id);
     return false;
        }
        this.update((list) => [{ ...item, addedAt: Date.now() }, ...list]);
        return true;
    }

    remove(type: FavoriteType, id: number): void {
        this.update((list) => list.filter((item) => !(item.type === type && item.id === id)));
    }

    private update(change: (list: FavoriteItem[]) => FavoriteItem[]): void {
        const next = change(this.itemsSignal());
 this.itemsSignal.set(next);
        try {
     localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
        } catch {
     // Stockage plein ou indisponible (navigation privée) : les favoris restent valables jusqu'au rechargement.
        }
    }

    private load(): FavoriteItem[] {
 try {
            if (typeof localStorage === 'undefined') return [];
     const parsed: unknown = JSON.parse(localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]');
     if (!Array.isArray(parsed)) return [];

     const seen = new Set<string>();
            const items: FavoriteItem[] = [];
     for (const value of parsed) {
  const item = this.normalize(value);
         const key = item ? `${item.type}:${item.id}` : '';
         if (!item || seen.has(key)) continue;
         seen.add(key);
  items.push(item);
     }
     return items;
        } catch {
     return [];
 }
    }

    private normalize(value: unknown): FavoriteItem | null {
        if (typeof value !== 'object' || value === null) return null;
        const { type, id, title, imagePath, addedAt } = value as Record<string, unknown>;

 if (!FAVORITE_TYPES.includes(type as FavoriteType)) return null;
        if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0) return null;
 if (typeof title !== 'string' || !title.trim()) return null;

        return {
     type: type as FavoriteType,
     id,
     title,
     imagePath: typeof imagePath === 'string' && imagePath ? imagePath : null,
     addedAt: typeof addedAt === 'number' && Number.isFinite(addedAt) ? addedAt : 0,
        };
    }
}
