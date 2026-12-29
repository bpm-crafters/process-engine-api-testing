# Specification

## Purpose and modules

`process-engine-api-testing` provides an engine-agnostic contract for customer process tests.
Shared scenarios and business stages run unchanged across engines; runners supply initializer
selection, application setup, and engine-specific BPMN resources.

| Module | Responsibility |
| --- | --- |
| `core` | Context, runtime/query/assertion contracts, configuration, and initializer SPI. |
| `coverage` | Event aggregation, BPMN snapshots, and standalone coverage reports. |
| `jgiven` | Customer stages, reusable steps, and JUnit lifecycle integration. |
| `contract` | Reusable adapter compatibility suites and reference BPMN models. |
| `bom` | Dependency version alignment. |

Adapter implementations and customer-facing adapter testing artifacts belong in adapter
repositories. Shared customer code depends on the testing contracts and `process-engine-api`;
only runners add adapter integration dependencies. Public contracts and shared tests must not
import engine runtime classes or adapter-specific stages.

Public packages separate `api` contracts, `config` settings, `bootstrap` discovery, and
`jgiven` integration. Bootstrap creates infrastructure outside scenario steps.

## Context and API boundaries

`ProcessTestContext` is the single public runtime root, supplied as one scenario-state object.
It groups runtime clients, snapshot queries, assertions, capabilities, diagnostics, and payload
mutation/snapshots. A selected initializer creates a context per scenario; the JUnit extension
closes it after the test.

Reuse existing Process Engine API clients, commands, `TaskInformation`, and `ProcessInformation`.
Task information remains metadata-driven; no parallel public task wrapper is introduced.

- Queries return current snapshots and collections without waiting or polling.
- Assertions own waiting, timeouts, presence/uniqueness checks, and diagnostic failures.
- Restrictions are explicit, applied before optional `Predicate<TaskInformation>` filtering,
  and fail eagerly when unsupported. Testing APIs expose support through `RestrictionAware`.
- Without a predicate, every restricted result matches. Process assertions use parameters,
  without a public `Predicate<ProcessInformation>` model.
- Payloads use `Map<String, Any?>`; snapshots are detached from engine state.

## Scenario state and stages

The common state holds one context, current instance ID, process snapshot, task, and captured
exception. The instance ID is authoritative; any process snapshot must refer to that instance.
One task slot serves both user and external tasks.

`ActionStage` and `AssertStage` are sibling specializations of `ProcessStage`. The base owns
shared state, selection, and synchronization; actions describe events and assertions describe
outcomes. Domain stages extend these classes and translate business vocabulary into generic
operations, with protected context access for advanced cases.

Public methods use Java/Kotlin camelCase and optional JGiven `@Description` labels. They return
`self()` for Java chaining; Kotlin receiver blocks ignore that return value. Kotlin default
arguments have `@JvmOverloads`. Customer stage classes must be non-final for JGiven subclassing.
Reusable fragments use `Step<STAGE> = STAGE.() -> Unit`, created with `step { ... }` and executed
through `given`, `whenever`, or `then`.

Payloads default to an empty map, restrictions to empty common restrictions, and nullable
selectors to `null`. Missing required scenario state fails clearly.

### Operations

| Area | Behavior |
| --- | --- |
| Deployment | Explicit classpath-resource or `DeployBundleCommand` action; never implicit initialization. |
| Start | Start by definition, at an element, or by message; make the instance current. |
| Selection | Wait for exactly one user or external task; zero or multiple matches fail. |
| Task actions | Complete user/external tasks, assign user tasks, fail external tasks, or throw BPMN errors. Combined select-and-act verbs are supported. |
| Waits | `processWaitsInUserTask` selects the current task; `processWaitsInElement` waits for an active element. |
| Paths | Assert passed elements, order, or absence using BPMN element IDs. |
| Outcomes | Assert completion, incidents, payload contents, and task metadata. |
| Interaction | Correlate messages, send signals, update process or selected user-task payloads. |
| Exceptions | Actions fail fast by default; explicit capture may wrap custom logic, followed by type assertions. |
| Time | `timePasses` requires `supportsTimeTravel()`; unsupported use fails clearly. |

Direct task-ID selection and a symmetric external-task wait verb are not required.

### Asynchronous completion

Process-affecting runtime operations complete only after their engine-specific side effects are
observable through query/assertion APIs, including work due after advancing time. Accepting a
command alone is insufficient. Adapters may release deferred work deterministically or await
normal executors, with the same public semantics.

Scenarios synchronize through meaningful selection or assertion steps. Assertions own polling;
there is no generic `processContinues()` step or continuation capability.

## Initializer discovery and configuration

Initializers use Java `ServiceLoader` and stable adapter qualifiers such as `c7embedded`,
`c7remote`, and `c8`. `@UseProcessTestInitializer` selects one on the concrete class or superclass
chain. Interfaces and enclosing classes are not scanned. Without an annotation, exactly one
available initializer is auto-selected. Resolution errors include the requested qualifier,
discovered qualifiers, and implementation class names.

The annotation accepts adapter-specific `key=value` configuration; malformed entries fail before
initialization. Optional `ProcessTestPropertyProvider` classes have public no-argument
constructors and receive the concrete test class and explicit annotation configuration. They
contribute properties before initialization without requiring an existing application context.
Later providers override earlier ones; explicit annotation values override all providers.
Adapters apply defaults only for absent keys. Shared code does not interpret adapter settings.

`ProcessTestInitializationRequest` contains the concrete class, resolved configuration, and
invocation-bound event sink. Initializers own engine context creation/cleanup, while runners
own application/domain driver setup. The extension finds a `ProcessTestContextAware` receiver
from innermost to outermost test instance independently of initializer annotation resolution.

## Coverage

Core defines `EventCollector.record(ProcessEvent)`. Events identify flow-node start/end or
sequence-flow traversal, element/model keys, element type, and timestamp. Producers receive
only the sink and need no JUnit metadata.

The extension creates a shared root-store `CoverageCollector` before the tests and supplies an
invocation-bound sink through `ProcessTestInitializationRequest.eventCollector` to every
initializer. Adapters without coverage support simply emit no events; there is no coverage
capability flag. Model queries are driven only by recorded events, and closing a collector
without recorded events skips reporting.

Collection is thread-safe. Each bound sink retains its invocation's unique ID, outer-to-inner
class path, and method across asynchronous workers. Nested, repeated, and parameterized tests
remain distinguishable, including invocations with zero events when the run contains other recorded events.

After each test, distinct model keys from that invocation's events are queried via
`ProcessTestQueryApi.getProcessModelXml` before its context closes. Context cleanup still runs
if retrieval fails; a simultaneous cleanup failure is suppressed onto the retrieval failure.
No engine context is retained for reporting.

Model lookup rules:

- Query each key through each invocation's own context so a different deployment is not hidden.
- A key matches a BPMN process ID. Unavailable/unsupported XML returns `null`; preserve events
  and identify the missing model. Ambiguous versions must not select arbitrary XML.
- Deduplicate identical XML; reject different XML under the same key.
- Include only models referenced by events, not every deployment.

`CoverageCollector.close()` freezes collection and reports once with detached, unmodifiable
snapshots. JUnit root-store automatic resource closing finalizes the run after all classes;
class teardown must not close the collector. Recording after closure fails. Reporting failures
propagate without retry. Producers must finish asynchronous work before shutdown.

The default writer creates `report.html`, `report.json`, and `THIRD-PARTY-NOTICES.txt` under
`target/process-test-coverage`, configurable with
`process-engine-api-testing.coverage.output-directory`. A custom callback receives a
`CoverageReport` of executions, events, and models. Separate JVMs require separate directories;
report merging and enforcement of per-method event-emission windows remain follow-on work.

Coverage counts unique visited flow nodes and sequence flows within the identified process and
its subprocesses against those elements in BPMN XML. Unknown event IDs do not inflate totals;
empty models have zero coverage. Missing XML is reported as unavailable, without inferring a
denominator from events. XML parsing disables DOCTYPEs and external entity resolution.

The standalone HTML viewer works offline and filters by model, class hierarchy, or invocation.
It supports BPMN highlighting, zoom, model download, and sequence-flow expression overlays.
Selection/toggle changes preserve the viewport; class expansion is independent of scope.
Engine-specific listener/delegate overlays are excluded. The frontend retains upstream license
notices and is built and tested by Maven using pinned tools and lockfile dependencies.
JSON schema version 1 exports `models`, `suites`, `runs`, and event fields, with stable string
identities instead of reflection objects. Embedded JSON must not allow model text to terminate
HTML script data.

Adapter follow-on: forward engine events to the initialization request sink and implement model
XML retrieval when coverage is supported. Keep engine classes in adapter repositories.

## Adapter compatibility and acceptance

`contract` supplies abstract JUnit/JGiven suites organized by feature and optional capability.
Adapters provide thin concrete runners with initializer selection and logical model mappings;
shared suites contain no engine types or adapter-private helpers. C7 BPMN models under
`contract/src/main/resources/reference/c7` document adapter mapping responsibilities and serve
as design references rather than shared deployable fixtures.

Acceptance requires identical shared scenarios, business stages, and constants across engine
runners. Only dependencies, setup, and BPMN resources vary. The initial cross-engine scenario
targets `c7remote` and `c8`: explicit deployment, start, external-task selection/completion,
user-task selection/completion, message correlation, path assertion, and completion. It avoids
embedded-only assumptions and time control.

## Exclusions

Decision testing, customer-facing subscriptions, generic multi-instance orchestration, raw engine
escape hatches, and direct task-ID selection are outside the initial scope. Stop/cancel requires
a corresponding engine-agnostic runtime API first. Legacy adapter public testing stages are
removed after migration as a breaking adapter change.
