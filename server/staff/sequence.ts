/*
 * @id     staff.sequence
 * @do     serialiser_par_cle
 * @role   concurrence
 * @layer  domaine
 * @human  Staff : outils de concurrence purs — file par clé (trames d'un relais traitées dans l'ordre, une session à la fois) et verrou « une seule opération en vol par clé » (démarrage d'une session).
 */

/**
 * File par clé : chaque tâche d'une même clé attend la fin de la précédente (succès ou échec) ; des clés différentes
 * avancent en parallèle. Une erreur est remise au `surErreur` et n'interrompt jamais la file.
 */
export class FileParCle<K> {
  private queues = new Map<K, Promise<void>>();
  constructor(private surErreur: (e: unknown, cle: K) => void = () => undefined) {}

  ajouter(cle: K, tache: () => Promise<void>): Promise<void> {
    const avant = this.queues.get(cle) ?? Promise.resolve();
    const suite = avant.then(tache).catch((e) => this.surErreur(e, cle));
    this.queues.set(cle, suite);
    // Nettoyage : la clé disparaît quand sa file est vide (pas de fuite de mémoire).
    void suite.then(() => { if (this.queues.get(cle) === suite) this.queues.delete(cle); });
    return suite;
  }

  /** Nombre de clés ayant une file en cours (pour les tests). */
  get taille(): number { return this.queues.size; }
}

/**
 * Verrou « une seule en vol » : un deuxième appel pour la même clé pendant que le premier tourne reçoit la MÊME promesse
 * (pas de second lancement). La clé est libérée à la fin, succès ou échec. La promesse est posée avant tout `await`.
 */
export class UneSeuleEnVol<K, T> {
  private enCours = new Map<K, Promise<T>>();
  executer(cle: K, f: () => Promise<T>): Promise<T> {
    const deja = this.enCours.get(cle);
    if (deja) return deja;
    const p = (async () => f())().finally(() => { if (this.enCours.get(cle) === p) this.enCours.delete(cle); });
    this.enCours.set(cle, p);
    return p;
  }
  occupe(cle: K): boolean { return this.enCours.has(cle); }
}
