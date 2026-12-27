# Carrot Wiki

Public bilingual documentation preview. All rules and legal documents remain drafts.

Edit the `content/*.mdx` or nested MDX articles on GitHub. Introduction is `content/introduction.mdx`, rendered at `/wiki/`.
Keep the metadata line and the Russian and English section comments. Edit Markdown within each section. Safe declarative MDX components:

- `<Callout title="Notice">Text</Callout>`
- `<Button href="/wiki/start" text="How to join" />`
- `<Image src="https://example.com/image.png" alt="Description" caption="Caption" size="medium" align="center" />`

JavaScript expressions, imports, exports and arbitrary JSX are intentionally not enabled in article bodies. GitHub Actions rebuilds and publishes after commits to main.

Node.js 24: `npm ci`, `npm test`, `npm run build`.
## Navigation and new articles
Create a file such as content/guides/first-build.mdx by copying an existing article and editing the metadata, RU and EN sections. Its URL is /wiki/guides/first-build.
Use sidebar.json to order links. standalone links appear above categories. Each category has titleRu, titleEn, optional folder and items (slugs without extensions). New files in a category folder are listed automatically. New folders not listed in sidebar.json also receive an automatic category.