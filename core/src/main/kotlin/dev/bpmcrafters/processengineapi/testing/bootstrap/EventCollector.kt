package dev.bpmcrafters.processengineapi.testing.bootstrap

import java.time.Instant

/**
 * Event collector for recording process execution events by the adapter.
 */
fun interface EventCollector {
  fun record(processEvent: ProcessEvent)
}

enum class EventType {
  FLOW_NODE_START,
  FLOW_NODE_END,
  SEQUENCE_FLOW_TAKE
}

/**
 * Engine-independent process execution event.
 */
data class ProcessEvent(
  /**
   * Type of the event.
   */
  val type: EventType,
  /**
   * Definition key of the element where the event happened.
   */
  val elementDefinitionKey: String,
  /**
   * Type of the events element.
   */
  val elementType: String,
  /**
   * Key of the model in which the event happened (process definition key).
   */
  val processModelKey: String,
  /**
   * Timestamp when the event happened.
   */
  val timestamp: Long = Instant.now().epochSecond
)
