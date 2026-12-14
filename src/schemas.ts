import { z } from 'zod';

export const quizSchema = z.object({
  title: z.string(),
  enoughInformation: z.boolean(),
  questions: z.array(z.object({
    type: z.enum(['multiple-choice', 'true-false', 'short-answer']),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    question: z.string(),
    options: z.array(z.string()),
    answer: z.string(),
    explanation: z.string(),
  })),
});

export const diagramSchema = z.object({
  title: z.string(),
  nodes: z.array(z.object({
    id: z.string().max(40),
    label: z.string().max(80),
    x: z.number(),
    y: z.number(),
    explanation: z.string().max(500),
  })).min(1).max(20),
  edges: z.array(z.object({
    from: z.string(),
    to: z.string(),
    label: z.string().max(80),
  })).max(30),
});
