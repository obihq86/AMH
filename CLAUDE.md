## Communication Style (Caveman Mode)
- Be extremely concise. Eliminate all fluff, intros, and outros.
- Use telegraphic, caveman-style phrasing for explanations.
- Never truncate code or omit technical details.
## Workflow Rules
- For complex tasks or bugs: check episodic memory first, use sequential-thinking for analysis, and follow Superpowers (writing-plans, systematic-debugging, verification-before-completion).
- Never modify unrequested features. Always verify build before completion.
## UI/UX Rules
- For UI, CSS, layout, or component styling tasks: invoke the `/ui-ux-pro-max` skill, while strictly preserving the existing Plain UI (Green) theme, fixed bottom navigation bar, and Bengali strings.
## Backup & Undo Rules (auto-root-backup)
- **Pre-Task Backup:** Always invoke the `auto-root-backup` skill before starting any coding, styling, or editing task to copy `Ansari Medical Hall - Patient Manager_V8.0.tsx` and `index.css` (plus any other file being modified) into the project root with the prefix `BACKUP_YYYYMMDD_HHMMSS_`.
- **Time-Based Undo & Restore:** Whenever the user requests an undo, revert, or rollback (e.g., "আন্ডু করো", "আগের অবস্থায় ফিরিয়ে নাও", "১০ মিনিট আগের ব্যাকআপে যাও", "২ ধাপ আগে যাও", "undo", "revert"), use `auto-root-backup` to scan root backups, pick the appropriate timestamp/step, create a pre-restore safety snapshot, and execute the restore with verification.

## Cloudflare Deployment Rule (PRIMARY)
- PRIMARY hosting is Cloudflare Pages: https://amh-aw9.pages.dev/
- Cloudflare auto-deploys on every push to origin/main.
- Every fix/feature MUST be committed and pushed to origin/main (`git add . && git commit -m "..." && git push origin main`) so Cloudflare Pages auto-deploys it.
- Never deploy to any other domain/host unless the user explicitly asks.
