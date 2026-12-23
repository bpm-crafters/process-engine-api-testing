package dev.bpmcrafters.processengineapi.testing.coverage

/** Final run snapshot; reflection-based invocation identities are converted to DTOs only when exporting. */
data class CoverageReport(
  val executions: List<TestExecution>,
  val events: List<CoverageCollector.RecordedEvent>,
  val models: List<CoverageModel>,
)
