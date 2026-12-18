/** Textes de la section « Avis des utilisateurs », par langue (ISO 639-1). */
export interface ReviewLabels {
    title: string;
    none: string;
    readMore: string;
    readLess: string;
    showMore: string;
    showLess: string;
    anonymous: string;
    source: string;
    translating: string;
    translationError: string;
    retry: string;
    showOriginal: string;
    showTranslation: string;
    /** Mention affichée sur un avis traduit, ex. « Traduit de l'anglais ». */
    translatedFrom: (languageName: string) => string;
    /** Mention affichée quand l'original est affiché, ex. « Version originale (anglais) ». */
    original: (languageName: string) => string;
}

/** « de l'anglais », « de l'hébreu », mais « du hindi », « du portugais »… */
function frenchFrom(languageName: string): string {
    const elided =
        /^[aeiouyàâéèêëîïôöûüœh]/i.test(languageName) && !/^h(indi|ongrois)/i.test(languageName);
    return elided ? `de l’${languageName}` : `du ${languageName}`;
}

export const REVIEW_LABELS: Record<string, ReviewLabels> = {
    fr: {
        title: 'Avis des utilisateurs',
        none: 'Aucun avis pour ce film pour le moment',
        readMore: 'Lire la suite',
        readLess: 'Réduire',
        showMore: 'Voir tous les avis',
        showLess: 'Voir moins d’avis',
        anonymous: 'Anonyme',
        source: 'Lire sur TMDB',
        translating: 'Traduction en cours…',
        translationError: 'Traduction indisponible',
        retry: 'Réessayer',
        showOriginal: 'Voir l’original',
        showTranslation: 'Voir la traduction',
        translatedFrom: (name) => `Traduit ${frenchFrom(name)}`,
        original: (name) => `Version originale (${name})`,
    },
    en: {
        title: 'User reviews',
        none: 'No reviews for this movie yet',
        readMore: 'Read more',
        readLess: 'Show less',
        showMore: 'Show all reviews',
        showLess: 'Show fewer reviews',
        anonymous: 'Anonymous',
        source: 'Read on TMDB',
        translating: 'Translating…',
        translationError: 'Translation unavailable',
        retry: 'Retry',
        showOriginal: 'Show original',
        showTranslation: 'Show translation',
        translatedFrom: (name) => `Translated from ${name}`,
        original: (name) => `Original (${name})`,
    },
    es: {
        title: 'Reseñas de usuarios',
        none: 'Todavía no hay reseñas de esta película',
        readMore: 'Leer más',
        readLess: 'Mostrar menos',
        showMore: 'Ver todas las reseñas',
        showLess: 'Ver menos reseñas',
        anonymous: 'Anónimo',
        source: 'Leer en TMDB',
        translating: 'Traduciendo…',
        translationError: 'Traducción no disponible',
        retry: 'Reintentar',
        showOriginal: 'Ver original',
        showTranslation: 'Ver traducción',
        translatedFrom: (name) => `Traducido del ${name}`,
        original: (name) => `Versión original (${name})`,
    },
    de: {
        title: 'Nutzerkritiken',
        none: 'Noch keine Kritiken zu diesem Film',
        readMore: 'Weiterlesen',
        readLess: 'Weniger anzeigen',
        showMore: 'Alle Kritiken anzeigen',
        showLess: 'Weniger Kritiken',
        anonymous: 'Anonym',
        source: 'Auf TMDB lesen',
        translating: 'Wird übersetzt…',
        translationError: 'Übersetzung nicht verfügbar',
        retry: 'Erneut versuchen',
        showOriginal: 'Original anzeigen',
        showTranslation: 'Übersetzung anzeigen',
        translatedFrom: (name) => `Übersetzt aus: ${name}`,
        original: (name) => `Original (${name})`,
    },
    it: {
        title: 'Recensioni degli utenti',
        none: 'Ancora nessuna recensione per questo film',
        readMore: 'Continua a leggere',
        readLess: 'Riduci',
        showMore: 'Mostra tutte le recensioni',
        showLess: 'Meno recensioni',
        anonymous: 'Anonimo',
        source: 'Leggi su TMDB',
        translating: 'Traduzione in corso…',
        translationError: 'Traduzione non disponibile',
        retry: 'Riprova',
        showOriginal: 'Mostra originale',
        showTranslation: 'Mostra traduzione',
        translatedFrom: (name) => `Tradotto da: ${name}`,
        original: (name) => `Versione originale (${name})`,
    },
    pt: {
        title: 'Avaliações dos usuários',
        none: 'Ainda não há avaliações deste filme',
        readMore: 'Ler mais',
        readLess: 'Mostrar menos',
        showMore: 'Ver todas as avaliações',
        showLess: 'Ver menos avaliações',
        anonymous: 'Anônimo',
        source: 'Ler no TMDB',
        translating: 'Traduzindo…',
        translationError: 'Tradução indisponível',
        retry: 'Tentar novamente',
        showOriginal: 'Ver original',
        showTranslation: 'Ver tradução',
        translatedFrom: (name) => `Traduzido do ${name}`,
        original: (name) => `Versão original (${name})`,
    },
    nl: {
        title: 'Gebruikersrecensies',
        none: 'Nog geen recensies voor deze film',
        readMore: 'Lees meer',
        readLess: 'Minder tonen',
        showMore: 'Alle recensies tonen',
        showLess: 'Minder recensies',
        anonymous: 'Anoniem',
        source: 'Lezen op TMDB',
        translating: 'Bezig met vertalen…',
        translationError: 'Vertaling niet beschikbaar',
        retry: 'Opnieuw proberen',
        showOriginal: 'Origineel tonen',
        showTranslation: 'Vertaling tonen',
        translatedFrom: (name) => `Vertaald uit het ${name}`,
        original: (name) => `Origineel (${name})`,
    },
};
