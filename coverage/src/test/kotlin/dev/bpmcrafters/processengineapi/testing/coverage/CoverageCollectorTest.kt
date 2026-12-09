package dev.bpmcrafters.processengineapi.testing.coverage

import dev.bpmcrafters.processengineapi.testing.bootstrap.EventType
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessEvent
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import dev.bpmcrafters.processengineapi.testing.api.ProcessTestQueryApi
import org.mockito.Mockito.*
import java.util.concurrent.CompletableFuture

class CoverageCollectorTest {
  @Test
  fun `bound collectors retain identity across overlapping asynchronous invocations`() {
    val reports = mutableListOf<List<CoverageCollector.RecordedEvent>>()
    val collection = CoverageCollector { reports.add(it.events) }
    val classes = mutableListOf<Class<*>>(javaClass)
    val method = javaClass.getDeclaredMethod("fixture")
    val first = TestExecution("first", classes, method)
    val second = TestExecution("second", classes, method)
    val firstCollector = collection.forExecution(first)
    val secondCollector = collection.forExecution(second)
    classes.clear()
    val before = collection.events()

    val tasks = (1..100).flatMap {
      listOf(
        CompletableFuture.runAsync { firstCollector.record(ProcessEvent(
          EventType.FLOW_NODE_START,
          "order",
          "start",
          "model"
        )) },
        CompletableFuture.runAsync { secondCollector.record(ProcessEvent(
          EventType.FLOW_NODE_END,
          "order",
          "end",
          "model")) },
      )
    }
    CompletableFuture.allOf(*tasks.toTypedArray()).join()

    assertThat(before).isEmpty()
    assertThat(first.testClasses).containsExactly(javaClass)
    val events = collection.events()
    assertThat(events).hasSize(200)
    assertThat(events.filter { it.execution === first }).hasSize(100)
      .allSatisfy { assertThat(it.processEvent.elementType).isEqualTo("start") }
    assertThat(events.filter { it.execution === second }).hasSize(100)
      .allSatisfy { assertThat(it.processEvent.elementType).isEqualTo("end") }
    assertThatThrownBy { (events as MutableList).clear() }
      .isInstanceOf(UnsupportedOperationException::class.java)
    assertThat(reports).isEmpty()
    collection.close()
    collection.close()
    assertThat(reports).hasSize(1)
    assertThat(reports.single()).containsExactlyElementsOf(events)
    assertThatThrownBy { firstCollector.record(ProcessEvent(EventType.FLOW_NODE_END, "order", "end", "model")) }
      .isInstanceOf(IllegalStateException::class.java)
      .hasMessage("Coverage collection has already finished.")
    assertThat(collection.events()).containsExactlyElementsOf(events)
  }

  @Test
  fun `closing a run without registered executions skips reporting`() {
    var reports = 0
    val collection = CoverageCollector { reports++ }
    collection.close()
    collection.close()
    assertThat(reports).isZero()
    assertThatThrownBy {
      collection.forExecution(TestExecution("late", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
    }.isInstanceOf(IllegalStateException::class.java)
  }

  @Test
  fun `registered executions without events skip reporting`() {
    var reports = 0
    CoverageCollector { reports++ }.use { collection ->
      collection.forExecution(TestExecution("empty", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
      assertThat(collection.events()).isEmpty()
    }
    assertThat(reports).isZero()
  }

  @Test
  fun `reporting failures are propagated without retrying a partially written report`() {
    var attempts = 0
    val collection = CoverageCollector {
      attempts++
      error("Report could not be written")
    }
    collection.forExecution(TestExecution("test", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
      .record(ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "order"))
    assertThatThrownBy { collection.close() }
      .isInstanceOf(IllegalStateException::class.java)
      .hasMessage("Report could not be written")
    collection.close()
    assertThat(attempts).isEqualTo(1)
  }

  @Test
  fun `model queries are deduplicated and scoped to the invocation context`() {
    var snapshot: CoverageReport? = null
    val collection = CoverageCollector { snapshot = it }
    val method = javaClass.getDeclaredMethod("fixture")
    val first = collection.forExecution(TestExecution("first", listOf(javaClass), method))
    val second = collection.forExecution(TestExecution("second", listOf(javaClass), method))
    first.record(ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "order"))
    first.record(ProcessEvent(EventType.FLOW_NODE_END, "start", "startEvent", "order"))
    second.record(ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "other"))
    val firstQuery = mock(ProcessTestQueryApi::class.java)
    val secondQuery = mock(ProcessTestQueryApi::class.java)
    `when`(firstQuery.getProcessModelXml("order")).thenReturn(
      """<definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL"><process id="order"><startEvent id="start"/></process></definitions>"""
    )

    collection.collectModels("first", firstQuery)
    collection.collectModels("second", secondQuery)
    collection.close()

    verify(firstQuery).getProcessModelXml("order")
    verify(secondQuery).getProcessModelXml("other")
    verifyNoMoreInteractions(firstQuery, secondQuery)
    assertThat(requireNotNull(snapshot).models.map { it.key }).containsExactly("order")
    assertThat(requireNotNull(snapshot).events).hasSize(3)
  }

  @Test
  fun `invocations without events need no engine model queries`() {
    val collection = CoverageCollector {}
    val query = mock(ProcessTestQueryApi::class.java)
    collection.forExecution(TestExecution("empty", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
    collection.collectModels("empty", query)
    verifyNoInteractions(query)
  }

  private fun fixture() = Unit
}
