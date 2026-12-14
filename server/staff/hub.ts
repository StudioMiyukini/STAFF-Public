/*
 * @id     staff.hub
 * @do     orchestrer_sessions
 * @role   orchestration
 * @layer  service
 * @human  Staff : cœur du hub — lien WebSocket avec les relais, bus temps réel (SSE), événements normalisés, budgets, messagerie (bouche, oreilles, accusés), permissions.
 */
// Façade : le hub est découpé en modules dans ./hub/ (14/12) ; les importateurs gardent « ./hub ».
export * from './hub/bus';
export * from './hub/relais';
export * from './hub/lancement';
export * from './hub/evenements';
export * from './hub/messagerie';
export * from './hub/vues';
