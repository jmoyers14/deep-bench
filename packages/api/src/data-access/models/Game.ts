import { model, Schema } from "mongoose";

/** A scheduled game. `startsAt` is UTC; the team's time zone turns it into a wall-clock time. */
const gameSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, required: true },
    startsAt: { type: Date, required: true },
    opponent: { type: String, required: true, trim: true },
    rink: { type: String, default: "", trim: true },
  },
  { timestamps: true },
);

gameSchema.index({ teamId: 1, startsAt: 1 }, { unique: true });

export const GameModel = model("Game", gameSchema);
