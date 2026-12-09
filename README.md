# Jarvis Evolution Lab

Jarvis Evolution Lab is the research and engineering workspace for building, validating, and safely improving the Jarvis Android assistant/launcher.

## Product direction

- **Primary device:** Android phone.
- **Experience:** launcher-oriented assistant, not merely a standalone chat screen.
- **Voice:** adaptive English–Telugu interaction.
- **Operation:** online and offline capabilities where technically feasible; background operation subject to Android platform and battery restrictions.
- **Development:** modular agents, reproducible builds, automated tests, diagnostics, and controlled release workflows.

## Safety and change policy

- `main` is the stable integration branch; implementation work belongs on feature branches.
- AI-generated changes must be reviewed, tested, and proposed through pull requests.
- No agent may publish a release, change signing credentials, expose secrets, or modify protected production resources autonomously.
- Never commit API keys, access tokens, passwords, keystores, or personal data.
- Self-modification is limited to a disposable workspace and must pass validation before a human-approved merge.

## Repository status

The `evolution-foundation` branch contains the initial architecture and delivery plan. It is documentation-first; no Android application implementation or successful build is claimed yet.

## Start here

- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Security model](docs/SECURITY.md)

## License

No license has been selected yet. Until one is added, do not assume others have permission to reuse this repository's code.