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

Use `messageIsCorrelated(...)` and `signalIsSent(...)` for messages and signals.
`timePasses(duration)` requires `supportsTimeTravel()` and waits for due work to become observable.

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

Complete selected tasks with `userTaskIsCompleted(payload)` or `externalTaskIsCompleted(payload)`.
Both also accept a task key, restrictions, and predicate to select and complete in one step.
Use `selectedUserTaskIsAssignedTo(assignee)` for assignment, `externalTaskHasFailed(reason, retries)`
for failure, or `externalTaskIsCompletedWithError(...)` for a BPMN error.

`currentProcessPayloadIsUpdated(payload)` and `selectedUserTaskPayloadIsUpdated(payload)` mutate
payloads. `processPayloadContains(expected)` and `selectedTaskPayloadContains(expected)` check
that all supplied entries match, allowing additional values.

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

Extend `ActionStage` for business events and `AssertStage` for outcomes. `ProcessStage` supplies
shared state, selection, and waits. Keep stages non-final (`open` in Kotlin) for JGiven subclassing.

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

Keep BPMN-specific details in business steps. Advanced stages can access the protected grouped
`ProcessTestContext` for runtime clients, snapshot queries, assertions, payloads, capabilities,
and diagnostics. Queries return snapshots; assertions own waiting and polling.

Adapter maintainers can verify their integration with the reusable suites in
`process-engine-api-testing-contract`, supplying initializer selection and BPMN resource mappings.

## Coverage reports

The JUnit extension collects events supplied by adapters and writes a combined report after all
test classes and nested tests finish. Adapters without coverage support emit no events. No
recorded events means no model queries and no report.

Files appear under `target/process-test-coverage`:

- `report.html`: standalone offline viewer with BPMN highlighting, filtered by model, class, or
  test invocation. Use **All tests** to restore combined coverage.
- `report.json`: model XML and events with class/method identities for further processing.
- `THIRD-PARTY-NOTICES.txt`: report frontend licenses.

Set `-Dprocess-engine-api-testing.coverage.output-directory=...` to change the directory.
Coverage counts unique visited flow nodes and sequence flows against the retrieved BPMN model.
Missing XML is marked unavailable, with events preserved. Models without events are excluded;
different XML under the same model key is rejected. Separate test JVMs need separate directories.

Adapter initializers receive `request.eventCollector` and forward engine events to that sink
when coverage is supported.
Implement `ProcessTestQueryApi.getProcessModelXml(key)` to
supply BPMN XML: the extension queries each invocation's referenced models before closing its
context. The query defaults to `null` when retrieval is unsupported.
