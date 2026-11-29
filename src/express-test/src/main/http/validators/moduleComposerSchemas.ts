import { z } from "zod";

const localizedTextSchema = z.record(z.string(), z.string());
const exerciseTypeSchema = z.enum(["try_to_guess", "tell_me_more", "find_the_pair"]);
const gameModeSchema = z.enum(["find_the_pair", "challenge", "story_telling", "standard_qset"]);

export const listLibraryQuerySchema = z.object({
  exercise_type: exerciseTypeSchema.optional(),
  q: z.string().trim().max(120).optional(),
});

export const createLibrarySchema = z.object({
  slug: z.string().trim().min(1).max(120),
  exercise_type: exerciseTypeSchema,
  game_mode: gameModeSchema.optional(),
  name: localizedTextSchema.refine((obj) => Object.keys(obj).length > 0, "At least one localized name is required."),
  instructions: localizedTextSchema.optional().default({}),
  icon_name: z.string().trim().min(1).max(80).default("puzzle"),
  default_reward_pool: z.number().int().min(0).default(0),
});

const libraryQuestionSchema = z.object({
  position: z.number().int().min(0),
  content: z.record(z.string(), z.unknown()),
  reward_coins: z.number().int().min(0).default(0),
  is_active: z.boolean().optional().default(true),
});

export const createLibraryQSetSchema = z.object({
  title: localizedTextSchema.refine((obj) => Object.keys(obj).length > 0, "Title is required."),
  difficulty_index: z.number().int().min(0),
  position: z.number().int().min(0),
  default_reward_coins: z.number().int().min(0).optional().default(0),
  questions: z.array(libraryQuestionSchema).optional().default([]),
});

export const createDraftVersionSchema = z.object({
  baseVersionId: z.string().uuid().optional(),
  slug: z.string().trim().min(1).max(120).optional(),
  title: localizedTextSchema.optional(),
  description: localizedTextSchema.optional(),
  rewardCoins: z.number().int().min(0).optional(),
});

const draftQSetSchema = z.object({
  title: localizedTextSchema,
  difficulty_index: z.number().int().min(0),
  position: z.number().int().min(0),
  reward_coins: z.number().int().min(0).default(0),
  questions: z.array(libraryQuestionSchema).optional().default([]),
});

export const addLinkSchema = z.object({
  library_id: z.string().uuid(),
  position: z.number().int().min(0),
  reward_override: z.number().int().min(0).nullable().optional(),
});

export const updateLinkSchema = z.object({
  position: z.number().int().min(0).optional(),
  reward_override: z.number().int().min(0).nullable().optional(),
  draft_q_sets: z.array(draftQSetSchema).optional(),
});

export const publishDraftSchema = z.object({
  rewardCoins: z.number().int().min(0).optional(),
});
