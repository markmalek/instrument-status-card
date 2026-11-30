# Security

Instrument Status Card is JavaScript that runs in your browser as part of your Home
Assistant dashboards, with the same access to Home Assistant that the dashboard has.
It reads the states of the entities in its config, asks Home Assistant to open an
entity's dialog when you tap the header or a stat, and, when you press one of its
buttons, asks Home Assistant to run the action that button's config names. It runs no
action by itself. It shows a picture only from an address the config or one of its
entities gives; beyond that it makes no network request, and it stores nothing.

Problems worth reporting include: text from a config or an entity reaching the page as
markup or as CSS, a button running an action its config did not name or running it
without the press or the confirmation it should wait for, the card loading anything
from an address its config did not give, and a flaw in this repository's build or
release setup.

## Reporting a problem

Please don't open a public issue. Report it privately instead:
[open a security advisory](https://github.com/markmalek/instrument-status-card/security/advisories/new).

You'll get a reply within a week. Fixes go out as a new release, and the advisory is
published once people can update.

## Supported versions

Only the latest release gets fixes.

## How releases are made

The file the Marketplace installs is built by this repository's release workflow from
the tagged commit and attached to the release by that workflow. No file built on a
maintainer's computer is uploaded.
