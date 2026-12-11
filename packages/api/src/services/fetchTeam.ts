import type {
  Team,
  TeamRepository,
} from "../data-access/repositories/TeamRepository/TeamRepository.ts";
import { ServiceError } from "./errors.ts";

/** The stored team, or NOT_FOUND: shared by the services that need its name or time zone. */
export const fetchTeam = async (
  teamRepository: TeamRepository,
  teamId: string,
): Promise<Team> => {
  const team = await teamRepository.findById(teamId);
  if (!team) {
    throw new ServiceError("NOT_FOUND", "Team not found.");
  }
  return team;
};
