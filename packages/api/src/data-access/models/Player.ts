import { model, Schema } from "mongoose";
import { POSITIONS } from "../repositories/PlayerRepository/PlayerRepository.ts";

/** A roster entry, not an account. `phone` is E.164; it's how texts find the player. */
const playerSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true },
    nicknames: { type: [String], default: [] },
    phone: { type: String, default: null },
    position: { type: String, enum: POSITIONS, required: true },
  },
  { timestamps: true },
);

// Partial so several players can be saved without a phone yet.
playerSchema.index(
  { teamId: 1, phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);

export const PlayerModel = model("Player", playerSchema);
