/**
 * Dependency-injection tokens for the services. Side-effect-free so a consumer
 * can import a token without triggering DI registration.
 */
export const AUTH_SERVICE_TOKEN = "AuthService";
export const TEAM_SERVICE_TOKEN = "TeamService";
export const PLAYER_SERVICE_TOKEN = "PlayerService";
export const GAME_SERVICE_TOKEN = "GameService";
export const SCHEDULE_IMPORT_SERVICE_TOKEN = "ScheduleImportService";
