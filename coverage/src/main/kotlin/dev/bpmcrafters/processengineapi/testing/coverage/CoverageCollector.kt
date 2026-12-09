package dev.bpmcrafters.processengineapi.testing.coverage

import dev.bpmcrafters.processengineapi.testing.api.ProcessTestQueryApi
import dev.bpmcrafters.processengineapi.testing.bootstrap.EventCollector
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessEvent
import java.util.List.copyOf

/**
 * Accumulates coverage across a test run and reports a final snapshot when closed.
 * Runs without recorded events produce no report.
 * By default, writes standalone HTML and JSON reports. Supply a callback to replace reporting.
 */
class CoverageCollector(
  private val report: (CoverageReport) -> Unit = CoverageReportWriter()::write,
) : AutoCloseable {
  data class RecordedEvent(val execution: TestExecution, val processEvent: ProcessEvent)

  private val recordedEvents = mutableListOf<RecordedEvent>()
  private val models = linkedMapOf<String, CoverageModel>()
  private val executions = linkedMapOf<String, TestExecution>()
  private var closed = false

  /** A bound view retains its identity even when used on another thread. */
  fun forExecution(execution: TestExecution): EventCollector = synchronized(recordedEvents) {
    check(!closed) { "Coverage collection has already finished." }
    executions.putIfAbsent(execution.uniqueId, execution)
    EventCollector { processEvent ->
      synchronized(recordedEvents) {
        check(!closed) { "Coverage collection has already finished." }
        recordedEvents.add(RecordedEvent(execution, processEvent))
        Unit
      }
    }
  }

  /** Queries only this invocation's distinct model keys while its engine context is still open. */
  fun collectModels(executionId: String, query: ProcessTestQueryApi) {
    val keys = synchronized(recordedEvents) {
      check(!closed) { "Coverage collection has already finished." }
      recordedEvents.filter { it.execution.uniqueId == executionId }
        .map { it.processEvent.processModelKey }.distinct()
    }
    for (key in keys) {
      val xml = query.getProcessModelXml(key) ?: continue
      synchronized(recordedEvents) {
        check(!closed) { "Coverage collection has already finished." }
        val existing = models[key]
        require(existing == null || existing.xml == xml) {
          "Different BPMN models were retrieved with the same key '$key'."
        }
        if (existing == null) models[key] = CoverageModel.fromBpmn(key, xml)
      }
    }
  }

  /** Returns a detached, unmodifiable snapshot suitable for reporting. */
  fun events(): List<RecordedEvent> = synchronized(recordedEvents) { copyOf(recordedEvents) }

  /** Reports once, outside the collection lock. Outstanding event-producing work must be joined first. */
  override fun close() {
    val snapshot = synchronized(recordedEvents) {
      if (closed) return
      closed = true
      if (recordedEvents.isEmpty()) return
      CoverageReport(copyOf(executions.values), copyOf(recordedEvents), copyOf(models.values))
    }
    report(snapshot)
  }
}
