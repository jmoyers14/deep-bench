import type { Types } from "mongoose";
import { injectable } from "tsyringe";
import {
  type FlatReading,
  type ReadingCost,
  readingFrom,
} from "../../../classification/Classification.ts";
import { DuplicateKeyError, rethrowDuplicateKey } from "../../errors.ts";
import { isObjectId, toId } from "../../ids.ts";
import { MessageModel } from "../../models/Message.ts";
import type {
  Classification,
  Message,
  MessageChanges,
  MessageRecord,
  MessageRepository,
} from "./MessageRepository.ts";

/** Stored flat: every intent's fields, null where they don't apply. */
type ClassificationDoc = Omit<FlatReading, "gameId"> &
  ReadingCost & { gameId: Types.ObjectId | null };

type MessageDoc = Omit<
  MessageRecord,
  "playerId" | "gameId" | "classification"
> & {
  _id: Types.ObjectId;
  teamId: Types.ObjectId;
  playerId: Types.ObjectId | null;
  gameId: Types.ObjectId | null;
  classification: ClassificationDoc | null;
};

// Messages stored before an intent existed lack its fields, which read as null.
const toClassification = (doc: ClassificationDoc): Classification => ({
  ...readingFrom({
    intent: doc.intent,
    gameId: doc.gameId ? toId(doc.gameId) : null,
    certainty: doc.certainty,
    evidence: doc.evidence,
    status: doc.status ?? null,
    opponent: doc.opponent ?? null,
    result: doc.result ?? null,
    score: doc.score
      ? { first: doc.score.first, second: doc.score.second }
      : null,
  }),
  model: doc.model,
  inputTokens: doc.inputTokens,
  outputTokens: doc.outputTokens,
  latencyMs: doc.latencyMs,
});

const toMessage = (doc: MessageDoc): Message => ({
  id: toId(doc._id),
  teamId: toId(doc.teamId),
  playerId: doc.playerId ? toId(doc.playerId) : null,
  gameId: doc.gameId ? toId(doc.gameId) : null,
  opponent: doc.opponent ?? null,
  from: doc.from,
  body: doc.body,
  receivedAt: doc.receivedAt,
  providerMessageId: doc.providerMessageId,
  classification: doc.classification
    ? toClassification(doc.classification)
    : null,
  outcome: doc.outcome,
  resolvedAt: doc.resolvedAt ?? null,
});

@injectable()
export class MessageRepositoryImpl implements MessageRepository {
  async createOnce(
    teamId: string,
    record: MessageRecord,
  ): Promise<Message | null> {
    try {
      const doc = await new MessageModel({ teamId, ...record })
        .save()
        .catch(rethrowDuplicateKey);
      return toMessage(doc.toObject() as MessageDoc);
    } catch (error) {
      // The provider's id is unique per team: a second delivery of the same text.
      if (error instanceof DuplicateKeyError) {
        return null;
      }
      throw error;
    }
  }

  async findById(teamId: string, messageId: string): Promise<Message | null> {
    if (!isObjectId(messageId)) {
      return null;
    }
    const doc = await MessageModel.findOne({
      _id: messageId,
      teamId,
    }).lean<MessageDoc | null>();
    return doc ? toMessage(doc) : null;
  }

  async update(
    teamId: string,
    messageId: string,
    changes: MessageChanges,
  ): Promise<Message | null> {
    if (!isObjectId(messageId)) {
      return null;
    }
    const doc = await MessageModel.findOneAndUpdate(
      { _id: messageId, teamId },
      changes,
      { returnDocument: "after" },
    ).lean<MessageDoc | null>();
    return doc ? toMessage(doc) : null;
  }

  async listRecentFromPlayer(
    teamId: string,
    playerId: string,
    { before, limit }: { before: Date; limit: number },
  ): Promise<Message[]> {
    const docs = await MessageModel.find({
      teamId,
      playerId,
      receivedAt: { $lt: before },
    })
      .sort({ receivedAt: -1 })
      .limit(limit)
      .lean<MessageDoc[]>();
    return docs.map(toMessage);
  }

  async listUnresolvedReview(teamId: string): Promise<Message[]> {
    const docs = await MessageModel.find({
      teamId,
      outcome: "review",
      resolvedAt: null,
    })
      .sort({ receivedAt: 1 })
      .lean<MessageDoc[]>();
    return docs.map(toMessage);
  }

  async listForTeam(teamId: string): Promise<Message[]> {
    const docs = await MessageModel.find({ teamId })
      .sort({ receivedAt: 1 })
      .lean<MessageDoc[]>();
    return docs.map(toMessage);
  }

  async removeAllForTeam(teamId: string): Promise<void> {
    await MessageModel.deleteMany({ teamId });
  }
}
