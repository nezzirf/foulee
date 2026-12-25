package fr.foulee.app;

/** Réponse à une demande de la page. */
interface Reponse { void ok(Object v); void ko(String erreur); }
