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
        createdAt: z.coerce.date().optional(),
        tags: z.array(z.string()).default([]),
        featured: z.boolean().default(false),
        draft: z.boolean().default(false),
        links: z
            .array(
                z.object({
                    label: z.string().trim().min(1),
                    url: z.url({ protocol: /^https?$/ }),
                    icon: z.string().optional(),
                }),
            )
            .optional(),
    });

const projects = defineCollection({
    loader: glob({ base: "./src/content/projects", pattern: "**/*.{md,mdx}" }),
    schema: entrySchema,
});

const notes = defineCollection({
    loader: glob({ base: "./src/content/notes", pattern: "**/*.{md,mdx}" }),
    schema: entrySchema,
});

export const collections = { projects, notes };
