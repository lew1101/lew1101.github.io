// @ts-check
import { defineConfig } from "astro/config";

import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";

import rehypeKatex from "rehype-katex";
import remarkMath from "remark-math";

// https://astro.build/config
export default defineConfig({
    site: "https://lew1101.github.io",

    vite: {
        plugins: [tailwindcss()],
        build: {
            // The shared site CSS is about 10 KiB compressed. Keep the larger PDF viewer CSS external.
            assetsInlineLimit: (file, contents) =>
                file.endsWith(".css") ? contents.length <= 56 * 1024 : undefined,
        },
    },

    markdown: {
        processor: unified({
            remarkPlugins: [remarkMath],
            rehypePlugins: [rehypeKatex],
        }),
    },

    integrations: [mdx()],
});
