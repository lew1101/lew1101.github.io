import { defineCollection } from "astro:content";
import type { SchemaContext } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const entrySchema = ({ image }: SchemaContext) =>
    z.object({
        title: z.string(),
        image: z.union([z.string().startsWith("/"), image()]).optional(),
        imageAlt: z.string().default(""),
        description: z.string().optional(),
        tags: z.array(z.string()).default([]),
        featured: z.boolean().default(false),
        draft: z.boolean().default(false),
    });

const projects = defineCollection({
    loader: glob({ base: "./src/content/projects", pattern: "**/*.{md,mdx}" }),
    schema: (context) => entrySchema(context).required({ image: true }),
});

const notes = defineCollection({
    loader: glob({ base: "./src/content/notes", pattern: "**/*.{md,mdx}" }),
    schema: entrySchema,
});

export const collections = { projects, notes };
