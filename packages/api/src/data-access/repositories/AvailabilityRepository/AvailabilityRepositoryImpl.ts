import { injectable } from "tsyringe";
import { DuplicateKeyError, rethrowDuplicateKey } from "../../errors.ts";
import { AvailabilityModel } from "../../models/Availability.ts";
import type {
  AvailabilityRecord,
  AvailabilityRepository,
} from "./AvailabilityRepository.ts";

@injectable()
export class AvailabilityRepositoryImpl implements AvailabilityRepository {
  async saveUnlessNewer(
    teamId: string,
    record: AvailabilityRecord,
  ): Promise<boolean> {
    try {
      await this.upsertUnlessNewer(teamId, record);
      return true;
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) {
        throw error;
      }
    }
    // A refused insert means either a newer row exists, or another first
    // write for this player and game won a race with ours. Once more tells
    // them apart: now a row exists, so the filter matches it unless it's newer.
    try {
      await this.upsertUnlessNewer(teamId, record);
      return true;
    } catch (error) {
      if (error instanceof DuplicateKeyError) {
        return false;
      }
      throw error;
    }
  }

  async clearUnlessNewer(
    teamId: string,
    {
      gameId,
      playerId,
      setAt,
    }: { gameId: string; playerId: string; setAt: Date },
  ): Promise<boolean> {
    await AvailabilityModel.deleteOne({
      teamId,
      gameId,
      playerId,
      setAt: { $lte: setAt },
    });
    const newer = await AvailabilityModel.exists({ teamId, gameId, playerId });
    return newer === null;
  }

  // Matches only a row that is no newer. When a newer row exists the filter
  // misses, the upsert tries to insert, and the unique (gameId, playerId)
  // index refuses it with a DuplicateKeyError.
  private async upsertUnlessNewer(
    teamId: string,
    record: AvailabilityRecord,
  ): Promise<void> {
    const { gameId, playerId, setAt } = record;
    await AvailabilityModel.updateOne(
      { teamId, gameId, playerId, setAt: { $lte: setAt } },
      { $set: { ...record, teamId } },
      { upsert: true },
    ).catch(rethrowDuplicateKey);
  }
}
