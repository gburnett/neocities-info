neocities-info
==============

Get information from a [neocities](http://neocities.org) site.

Install
-------
Requires Node.js 22 or later.

```bash
npm install -g neocities-info
```

Usage
-----
To retrieve info about your neocities site:
```bash
neocities-info
```
Input your neocities login credentials at the prompt and receive a string of json.

To retrieve info about another neocities site, for example kyledrake
```bash
neocities-info kyledrake
```
Input your neocities login credentials at the prompt and receive a string of json.

To retrieve info about multiple neocities sites, for example kyledrake and dragonquest
```bash
neocities-info kyledrake dragonquest
```
Input your neocities login credentials at the prompt and receive a string of json.

Releasing
---------
Releases are published to npm by GitHub Actions
([`release.yml`](.github/workflows/release.yml)) using npm trusted publishing,
so no npm token is needed. Versions follow [semver](https://semver.org).

1. In a pull request, bump the version: `npm version <major|minor|patch> --no-git-tag-version`.
2. After it merges, create a GitHub Release from `master` with the tag `v<version>`
   (for example `v1.0.0`), and generate the release notes.
3. Publishing the release runs lint and tests, checks the tag matches
   `package.json`, and publishes to npm.

The release notes are the changelog.
