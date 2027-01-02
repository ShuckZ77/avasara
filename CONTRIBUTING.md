# Contributing

Thank you for helping. Bug reports, ideas and pull requests are all welcome.

## Report a problem or suggest something
Open an [issue](https://github.com/ShuckZ77/Avasara/issues/new/choose). The form asks what you did, what happened and what you expected.

- Issues are public. Leave out names, emails, phone numbers, private booking links (`/b/...`) and API keys.
- Found a security problem? Don't open an issue. Follow [SECURITY.md](SECURITY.md).

## Change the code
1. For anything bigger than a small fix, open an issue first, so nobody does the work twice.
2. Fork the repo and run it on your computer (Node 22+ and pnpm). It needs no accounts or keys: without settings, the app keeps its data in your browser. See [Run it locally](README.md#run-it-locally).
3. Read [AGENTS.md](AGENTS.md). Its hard rules apply to people too: no secrets in git, no new dependency without asking, design tokens only, no personal data in logs. You can skip its "How to work" part, which is for AI agents.
4. Write or update a test, then make the change.
5. Run the checks:

   ```bash
   pnpm lint
   pnpm test
   pnpm build && pnpm check:bundle
   pnpm e2e    # uses your installed Chrome
   ```
6. Open a pull request. Say what changed and why. If people can see it, add a picture at phone width (360 px).

Never edit a database migration that has already been released. Add a new one: [docs/database-changes.md](docs/database-changes.md).

By contributing, you agree that your work is shared under the [MIT licence](LICENSE).
