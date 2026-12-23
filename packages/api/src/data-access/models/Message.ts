import { model, Schema } from "mongoose";

const scoreSchema = new Schema(
  {
    first: { type: Number, required: true },
    second: { type: Number, required: true },
  },
  { _id: false },
);

/**
 * What the model read in a message, plus what the call cost. Flat: a field
 * that doesn't belong to the intent is null.
 */
const classificationSchema = new Schema(
  {
    intent: {
      type: String,
      enum: [
        "availability",
        "opponent_out",
        "game_result",
        "sub_offer",
        "question",
        "chatter",
      ],
      required: true,
    },
    gameId: { type: Schema.Types.ObjectId, default: null },
    opponent: { type: String, default: null },
    status: { type: String, enum: ["in", "out", "maybe", null], default: null },
    result: { type: String, enum: ["win", "loss", "tie", null], default: null },
    score: { type: scoreSchema, default: null },
    certainty: { type: String, enum: ["clear", "ambiguous"], required: true },
    evidence: { type: String, default: "" },
    model: { type: String, required: true },
    inputTokens: { type: Number, required: true },
    outputTokens: { type: Number, required: true },
    latencyMs: { type: Number, required: true },
  },
  { _id: false },
);

/**
 * Every inbound text, kept whether or not it changed anything. The provider's
 * id makes a repeated delivery a no-op.
 */
const messageSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, required: true },
    playerId: { type: Schema.Types.ObjectId, default: null },
    // The game code resolved the message to; null for an unknown sender.
    gameId: { type: Schema.Types.ObjectId, default: null },
    // The team a player declined to play (opponent_out); null otherwise.
    opponent: { type: String, default: null },
    from: { type: String, required: true },
    body: { type: String, default: "" },
    receivedAt: { type: Date, required: true },
    providerMessageId: { type: String, required: true },
    classification: { type: classificationSchema, default: null },
    outcome: {
      type: String,
      enum: ["applied", "review", "ignored"],
      required: true,
    },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Per team, so one team's deliveries can never collide with another's.
messageSchema.index({ teamId: 1, providerMessageId: 1 }, { unique: true });
messageSchema.index({ teamId: 1, outcome: 1, resolvedAt: 1, receivedAt: 1 });
messageSchema.index({ teamId: 1, playerId: 1, receivedAt: -1 });

export const MessageModel = model("Message", messageSchema);
