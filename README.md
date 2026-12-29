# Process Engine API Testing

[![stable](https://img.shields.io/badge/lifecycle-STABLE-green.svg)](https://github.com/holisticon#open-source-lifecycle)
[![Development branches](https://github.com/bpm-crafters/process-engine-api-testing/actions/workflows/development.yml/badge.svg)](https://github.com/bpm-crafters/process-engine-api-testing/actions/workflows/development.yml)
[![Maven Central Version](https://img.shields.io/maven-central/v/dev.bpm-crafters.process-engine-api-testing/process-engine-api-testing-root)](https://maven-badges.herokuapp.com/maven-central/dev.bpm-crafters.process-engine-api-testing/process-engine-api-testing-root)

Engine-agnostic, customer-facing process testing support for
[Process Engine API](https://github.com/bpm-crafters/process-engine-api).

## 📚 Documentation

The documentation is available [here](https://bpm-crafters.github.io/process-engine-api-docs/stable/) or in its
[repository](https://github.com/bpm-crafters/process-engine-api-docs).

## Building

Run `./mvnw clean package` to build the library and the standalone coverage report frontend. Kotlin
compilation is explicitly bound before Java compilation for both production and test sources.
Both compilers target the Java 21 API, including when Maven runs on a newer JDK. The coverage
module caches its pinned Node LTS and Corepack versions in `coverage/.frontend/` and uses pnpm with a
frozen lockfile; a global Node or pnpm installation is not required for Maven builds. The cache survives
`mvn clean`. Matching versions are reused; changing a pinned version installs the requested replacement.

For frontend development, use the Node version in `coverage/.node-version` and the pnpm version in
`coverage/package.json`. From `coverage`, run `corepack pnpm install --frozen-lockfile`, then
`corepack pnpm dev`, `corepack pnpm build`, or `corepack pnpm test`.
