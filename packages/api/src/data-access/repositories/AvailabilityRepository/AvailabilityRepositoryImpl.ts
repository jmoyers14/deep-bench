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
    const { gameId, playerId, setAt } = record;
    try {
      // Matches only a row that is no newer. When a newer row exists the
      // filter misses, the upsert tries to insert, and the unique
      // (gameId, playerId) index refuses it: that refusal is "kept the newer".
      await AvailabilityModel.updateOne(
        { teamId, gameId, playerId, setAt: { $lte: setAt } },
        { $set: { ...record, teamId } },
        { upsert: true },
      ).catch(rethrowDuplicateKey);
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
}
