---
title: "Process Testing API|Stages"
---

# Process Testing API|Stages

`process-engine-api-testing` provides an adapter-neutral API for testing BPMN processes. Your
test describes the process behaviour; the selected adapter testing library supplies the engine
connection and its `ProcessTestInitializer`. This keeps the scenario free of engine runtime APIs
and lets it be reused when the underlying engine changes.

The primary API is the JGiven DSL in `process-engine-api-testing-jgiven`. Extend
`ProcessScenarioTest` with your action and assertion stages, and select an initializer when more
than one is available on the test class path:

=== "Kotlin"

    ```kotlin
    @UseProcessTestInitializer(MyAdapterProcessTestInitializer.QUALIFIER)
    class OrderProcessTest : ProcessScenarioTest<OrderActions, OrderAssertions>() {
      @Test fun `approved order completes`() {
        given {
          processIsDeployed("bpmn/order-approval.bpmn")
          processIsStartedByDefinition("order-approval")
        }
        whenever {
          userTaskIsCompleted("approve-order", mapOf("approved" to true))
        }
        then {
          processHasPassedInOrder("start", "approve-order", "end")
          processIsFinished()
        }
      }
    }
    open class OrderActions : ActionStage<OrderActions>()
    open class OrderAssertions : AssertStage<OrderAssertions>()
    ```

=== "Java"

    ```java
    @UseProcessTestInitializer(MyAdapterProcessTestInitializer.QUALIFIER)
    class OrderProcessTest extends ProcessScenarioTest<OrderActions, OrderAssertions> {
      @Test void approvedOrderCompletes() {
        given()
          .processIsDeployed("bpmn/order-approval.bpmn")
          .processIsStartedByDefinition("order-approval");
        when()
          .userTaskIsCompleted("approve-order", Map.of("approved", true));
        then()
          .processHasPassedInOrder("start", "approve-order", "end")
          .processIsFinished();
      }
    }
    class OrderActions extends ActionStage<OrderActions> {}
    class OrderAssertions extends AssertStage<OrderAssertions> {}
    ```

The initializer is discovered through `ServiceLoader`. If exactly one initializer is available,
`@UseProcessTestInitializer` is optional. An adapter can also define initializer configuration or
property providers through that annotation.

## Scenario methods

Each scenario represents one current process instance. Starting a process sets that instance;
selecting or waiting for a task sets the current task. Methods that operate on the current process
or task fail with a clear error when the required state has not been established.

### Deployment and process start

Use these `ActionStage` methods to prepare a process and make an instance current:

| Method | Purpose |
| --- | --- |
| `processIsDeployed(classpathResource)` | Deploy one BPMN resource from the test class path. |
| `processIsDeployed(deployBundleCommand)` | Deploy a bundle of resources using the Process Engine API command. |
| `processIsStartedByDefinition(definitionKey, payload, restrictions)` | Start a definition by key. |
| `processIsStartedByDefinitionAtElement(definitionKey, elementId, payload, restrictions)` | Start a definition at a specific BPMN element. |
| `processIsStartedByMessage(messageName, payload, restrictions)` | Start a process through a message start event. |

Payload and restrictions are optional for the start methods. Restrictions use the common
Process Engine API restriction model and are passed to the adapter before any optional filtering.

### Messages, signals, and time

Use `messageIsCorrelated(messageName, correlation, payload, restrictions)` to deliver a BPMN
message to a running process, and `signalIsSent(signalName, payload, restrictions)` to send a
signal. Both refresh the current process snapshot after delivery.

`timePasses(duration)` advances the engine clock for timer-based scenarios. It is available only
when the selected adapter reports `supportsTimeTravel()`. When it is supported, the method returns
after the work made due by that elapsed time can be observed through the testing API.

### Task selection and actions

Task-selection methods wait until exactly one matching task is available and make it the current
task:

| Method | Purpose |
| --- | --- |
| `processWaitsInUserTask(taskDescriptionKey, restrictions, predicate)` | Wait for a user task in the current process and select it. |
| `processWaitsInElement(elementId, restrictions)` | Wait for the current process to have an active token at a BPMN element. |
| `userTaskIsSelected(taskDescriptionKey, restrictions, predicate)` | Select exactly one available user task. |
| `externalTaskIsSelected(taskDescriptionKey, restrictions, predicate)` | Select exactly one available external task. |

`taskDescriptionKey` is optional. A `predicate` is an optional `Predicate<TaskInformation>` that
is applied after restrictions; it is useful when a key alone does not identify a task. An empty or
ambiguous match is an assertion failure, rather than an arbitrary task choice.

Once a task is selected, use one of these action methods:

| Method | Purpose |
| --- | --- |
| `userTaskIsCompleted(payload)` | Complete the selected user task. |
| `userTaskIsCompleted(taskDescriptionKey, payload, restrictions, predicate)` | Select and complete a user task in one step. |
| `selectedUserTaskIsAssignedTo(assignee)` | Change the selected user task's assignee. |
| `externalTaskIsCompleted(payload)` | Complete the selected external task. |
| `externalTaskIsCompleted(taskDescriptionKey, payload, restrictions, predicate)` | Select and complete an external task in one step. |
| `externalTaskIsCompletedWithError(errorCode, payload, errorMessage)` | Complete the selected external task by throwing a BPMN error. |
| `externalTaskIsCompletedWithError(taskDescriptionKey, errorCode, payload, errorMessage, restrictions, predicate)` | Select and complete an external task by throwing a BPMN error in one step. |
| `externalTaskHasFailed(reason, retries)` | Fail the selected external task with the remaining retry count. |

### Payload methods

`currentProcessPayloadIsUpdated(payload)` updates the current process payload.
`selectedUserTaskPayloadIsUpdated(payload)` updates local payload values of the selected user
task. To assert values, use `processPayloadContains(expectedPayload)` or
`selectedTaskPayloadContains(expectedPayload)`. Both assertions require all supplied entries to
match; they do not require the payload to contain only those entries.

## Outcome assertions

`AssertStage` owns outcome assertions. The adapter performs its configured polling and supplies
diagnostic failures, so tests should call these methods instead of implementing their own waits.

| Method | Purpose |
| --- | --- |
| `processHasPassed(elementIds)` | Verify that the current process passed every listed BPMN element. |
| `processHasPassedInOrder(elementIds)` | Verify that the listed BPMN elements were passed in the supplied order. |
| `processHasNotPassed(elementIds)` | Verify that none of the listed BPMN elements was passed. |
| `processIsFinished(restrictions)` | Wait until the current process completes. |
| `processHasIncidents(restrictions)` | Wait until the current process has at least one incident. |
| `selectedTaskHasMetadata(key, value)` | Verify metadata on the selected task. |

All process-path methods also accept restrictions as their first argument. BPMN element IDs are
used deliberately: they make the assertions independent of an engine's internal execution IDs.

## Extending the DSL

Create non-final subclasses of `ActionStage` and `AssertStage` for business vocabulary. JGiven
creates reporting subclasses at runtime, so Kotlin stages must be `open`. Generic methods remain
available in those stages, while domain methods can translate business language into the same
adapter-neutral operations.

### Stages and domain abstractions

Stages turn generic testing operations into business language. `ActionStage` owns events such as
starts, completions, messages, and signals. `AssertStage` owns paths, completion, incidents,
payload, and metadata assertions. `ProcessStage` supplies shared state, selection, and waits.

=== "Kotlin"

    ```kotlin
    open class LoanActions : ActionStage<LoanActions>() {
      fun anApplicationIsSubmitted(amount: Int) = step {
        processIsStartedByDefinition("loan", mapOf("amount" to amount))
      }
    }
    ```

=== "Java"

    ```java
    class LoanActions extends ActionStage<LoanActions> {
      LoanActions anApplicationIsSubmitted(int amount) {
        return processIsStartedByDefinition("loan", Map.of("amount", amount));
      }
    }
    ```

Keep changes caused by a BPMN refactoring inside these composed steps. Advanced stages can access
the protected grouped context APIs, but use generic stage operations where possible to retain
adapter-neutral semantics.

For advanced cases, stages provide protected access to the grouped `ProcessTestContext`: runtime
Process Engine API clients, snapshot queries, assertions, payload access, capabilities, and
diagnostics. Query APIs return snapshots only; waiting and assertion semantics belong to the
assertion API.

## Verifying adapter support

Adapter maintainers can use `process-engine-api-testing-contract` as a test dependency. It
contains abstract compatibility suites for user-task paths, user-task assignment, messages and
signals, timers, external tasks, and alternate starts. A concrete adapter test selects its
initializer and supplies a logical fixture mapping to its own BPMN resources. This verifies the
adapter integration without exposing engine types in the shared contract.

## Coverage reports

When the selected adapter forwards coverage events and supports querying its BPMN models, the
JUnit extension writes a combined report after all test classes and nested tests finish:

- `target/process-test-coverage/report.html`: open directly in a browser to select a model, class
  hierarchy, and test invocation, and inspect highlighted BPMN nodes and sequence flows.
- `target/process-test-coverage/report.json`: model XML and events with class/method identities for
  further processing.
- `target/process-test-coverage/THIRD-PARTY-NOTICES.txt`: licenses for the included report frontend.

In the report, expand a class using its chevron and select a class or test name to filter the diagram.
Use **All tests** to restore the model's combined coverage. Selection and display toggles preserve
zoom and pan. The model selection button remains available when opening a `?model=...` link.
All selection controls support keyboard navigation.

Configure the directory with `-Dprocess-engine-api-testing.coverage.output-directory=...`.
The report is standalone and works without a web server or internet connection. Coverage counts
unique visited flow nodes and sequence flows against all such elements in the retrieved model.
Repeated and parameterized invocations retain their own identities. After each test, the extension
queries models referenced by its coverage events before closing the engine context. If XML cannot be retrieved, the report lists the missing model and preserves its events
in JSON.

Adapter initializers receive an invocation-bound `request.eventCollector`. Their engine listeners
call `record(ProcessEvent(...))` without supplying test class or method metadata. The context's
`ProcessTestQueryApi.getProcessModelXml(processModelKey)` supplies BPMN XML from the engine when
queried at test teardown. Each distinct key is queried once per invocation that emits events for it.
The query's default returns `null` for adapters without model retrieval support.

Different XML retrieved under the same model key is rejected rather than combined into one diagram.
Deployments without coverage events are not included. Multiple test JVMs need separate output
directories; report merging is not implemented.
