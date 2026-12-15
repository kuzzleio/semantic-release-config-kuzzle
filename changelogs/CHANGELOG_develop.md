## [2.0.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.11.1...v2.0.0-develop.1) (2026-12-15)

### ⚠ BREAKING CHANGES

* **major-guard:** that opens the major 5 lands. The guard refused it, but
its details spoke of a breaking change bumping the major to 4. Such a
refusal now asks to land that breaking change first.

semantic-release runs the verifyRelease step of every plugin (settleAll),
so listing the guard first does not stop the other plugins from
verifying the release, as the comment claimed.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>

### Features

* **major-guard:** refuse a release outside the major of its branch ([#32](https://github.com/kuzzleio/semantic-release-config-kuzzle/issues/32)) ([9bb22f8](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/9bb22f8c6bee84dcb49973bf0746cbf2aff5aded))

### Bug Fixes

* **dependency-notes:** drop vite, lint and deps-dev scopes too ([2e6cdec](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/2e6cdec2c1e307d510a7d30b13530aee684c8bc4))

## [1.11.1-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.11.0...v1.11.1-develop.1) (2026-12-03)

### Bug Fixes

* **dependency-notes:** drop vite, lint and deps-dev scopes too ([2e6cdec](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/2e6cdec2c1e307d510a7d30b13530aee684c8bc4))
* **dependency-notes:** list shared releases once and drop tooling scopes ([35bc021](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/35bc0212e481f353577c20761fb054ca27d20e66))

## [1.11.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.10.0...v1.11.0-develop.1) (2026-12-03)

### Features

* **dependency-notes:** append what the Kuzzle dependencies bring to the notes ([80c589e](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/80c589ef8449d55f52d0d90e210e731fc0ffcea6))

### Bug Fixes

* **dependency-notes:** list shared releases once and drop tooling scopes ([35bc021](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/35bc0212e481f353577c20761fb054ca27d20e66))

## [1.10.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.9.0...v1.10.0-develop.1) (2026-12-02)

### Features

* **dependency-notes:** append what the Kuzzle dependencies bring to the notes ([80c589e](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/80c589ef8449d55f52d0d90e210e731fc0ffcea6))
* **slack:** send to clients button when Kourier holds the release ([6619f40](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/6619f4084b6fc0ebfdd33b6b99fe4057364c71ab))

## [1.9.0-develop.3](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.9.0-develop.2...v1.9.0-develop.3) (2026-11-24)

### Features

* **slack:** send to clients button when Kourier holds the release ([6619f40](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/6619f4084b6fc0ebfdd33b6b99fe4057364c71ab))

## [1.9.0-develop.2](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.9.0-develop.1...v1.9.0-develop.2) (2026-11-04)

### Bug Fixes

* **github:** skip release comments that crash the success step ([55885af](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/55885afa8e49a75821055a1dccc6c8ca2d1ef90c))

## [1.9.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.8.0...v1.9.0-develop.1) (2026-10-28)

### Features

* **kourier:** push the release event to Kourier on success ([ab7eeab](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/ab7eeabb70fc5ff2718ead18440e09293135375b))

## [1.8.0-develop.2](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.8.0-develop.1...v1.8.0-develop.2) (2026-10-28)

### Bug Fixes

* **slack:** drop the deps scope under the Dependencies section ([e3e429f](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/e3e429fb494f53646f0c5a83e3bed6f60bdda4d0))

## [1.8.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.7.3-develop.1...v1.8.0-develop.1) (2026-10-28)

### Features

* **slack:** render the release notification with Block Kit ([3b98635](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/3b9863546a04e90d9064b3d06fb03839ec8c4c44))

## [1.7.3-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.7.2...v1.7.3-develop.1) (2026-09-17)

### Bug Fixes

* **preset:** resolve the conventionalcommits preset from this package ([548baea](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/548baea191b3cd358cc53620b71e1e20a28e76cd)), closes [#12](https://github.com/kuzzleio/semantic-release-config-kuzzle/issues/12)

## [1.7.2-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.7.1...v1.7.2-develop.1) (2026-09-08)

### Bug Fixes

* **notes:** surface dependency work in the release notes ([ab8260c](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/ab8260c55452d8c5818897372d3d9b1b1b412616))

## [1.7.1-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.7.0...v1.7.1-develop.1) (2026-09-08)

### Bug Fixes

* **plugins:** publish the stable channel under the latest npm tag ([365e3ad](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/365e3ad03ef10d3f4db9ae8237874dcc48d4a3b1))

## [1.7.0-develop.2](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.7.0-develop.1...v1.7.0-develop.2) (2026-05-05)

## [1.7.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.6.0...v1.7.0-develop.1) (2026-05-05)

### Features

* add chore(deps) as a release for a patch ([6d4db52](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/6d4db5287334daa997d4194ccb3375eb68828d09))

## [1.6.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.5.0...v1.6.0-develop.1) (2026-04-17)

### Features

* add the possibility to build directly using semantic ([78101d2](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/78101d21c163565d59351dd43ea15c0d6b976bb8))

### Bug Fixes

* wrong variable name ([8f27456](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/8f274562b789b66bf1ae50913dc109e84adc154b))

## [1.5.0-develop.2](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.5.0-develop.1...v1.5.0-develop.2) (2026-02-03)

### Bug Fixes

* missing release version when publish ([458cbb9](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/458cbb9bf3b9cd30a2437a6ad788eae3d9145303))

## [1.5.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.4.0...v1.5.0-develop.1) (2026-02-03)

### Features

* publish workspace ([4da96b5](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/4da96b514543250392459f9e7f31ea07d235844d))

## [1.4.0-develop.5](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.4.0-develop.4...v1.4.0-develop.5) (2026-01-14)

### Features

* add exec plugin to update workspace version as well ([dfb6b8e](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/dfb6b8e6cbfbe9c5dd831142926e5310e936b359))
* update workspace version if any ([51d11e5](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/51d11e570286a3957180f743c3e761d37c1402ed))

## [1.4.0-develop.4](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.4.0-develop.3...v1.4.0-develop.4) (2026-01-14)

### Features

* place git plugins last, document function ([9be485f](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/9be485ffa9e0621b96371ec1c10f6000eb435d6e))

## [1.4.0-develop.3](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.4.0-develop.2...v1.4.0-develop.3) (2026-01-14)

### Features

* add assets in git plugin ([5831b6f](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/5831b6fcec0e2b97083b89c44e3e803b49ea0df0))

### Bug Fixes

* remove unused plugin ([5c24691](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/5c24691ce1cc75c91959abc27fc7e533ac4f65e2))

## [1.4.0-develop.2](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.4.0-develop.1...v1.4.0-develop.2) (2026-01-07)

### Features

* removed unwanted old changelog file ([3af5c79](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/3af5c79713dbd6cdc93f1c462916802883236889))

## [1.4.0-develop.1](https://github.com/kuzzleio/semantic-release-config-kuzzle/compare/v1.3.0...v1.4.0-develop.1) (2026-01-07)

### Features

* update changelog generation ([d4128a9](https://github.com/kuzzleio/semantic-release-config-kuzzle/commit/d4128a9b6e8044d66ad817d1fe2c442a1a8f739b))
