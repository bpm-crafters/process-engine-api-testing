package dev.bpmcrafters.processengineapi.testing.coverage

import com.google.gson.JsonParser
import dev.bpmcrafters.processengineapi.testing.api.ProcessTestQueryApi
import org.mockito.Mockito.*
import dev.bpmcrafters.processengineapi.testing.bootstrap.EventType
import dev.bpmcrafters.processengineapi.testing.bootstrap.ProcessEvent
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Files
import java.nio.file.Path

class CoverageReportWriterTest {
  @TempDir
  lateinit var directory: Path

  private val xml = """
    <definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL">
      <process id="order" name="&lt;/script&gt;&lt;script&gt;bad()&lt;/script&gt;">
        <startEvent id="start"/><subProcess id="sub"><userTask id="approve"/></subProcess>
        <endEvent id="end"/><sequenceFlow id="flow" sourceRef="start" targetRef="sub"/>
        <textAnnotation id="annotation"/><dataObjectReference id="data"/>
      </process>
      <process id="another"><userTask id="excluded"/></process>
    </definitions>
  """.trimIndent()

  @Test
  fun `close writes offline html and json with nested invocation identity and complete model denominator`() {
    val writer = CoverageReportWriter(directory)
    val collection = CoverageCollector(writer::write)
    val method = javaClass.getDeclaredMethod("fixture")
    val execution = TestExecution("invocation-1", listOf(javaClass, NestedFixture::class.java), method)
    val sink = collection.forExecution(execution)
    sink.record(ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "order", 123L))
    collection.collectModels("invocation-1", modelQuery(xml))
    collection.collectModels("invocation-1", modelQuery(xml))
    collection.forExecution(TestExecution("[test-template-invocation:#2]", listOf(javaClass, NestedFixture::class.java), method))
    assertThat(Files.exists(directory.resolve("report.html"))).isFalse()
    collection.close()

    val json = Files.readString(directory.resolve("report.json"))
    val data = JsonParser.parseString(json).asJsonObject
    assertThat(data["schemaVersion"].asInt).isEqualTo(1)
    val model = data["models"].asJsonArray.single().asJsonObject
    assertThat(model["totalElementCount"].asInt).isEqualTo(5)
    assertThat(model["flowNodeIds"].asJsonArray.map { it.asString }).containsExactly("start", "sub", "approve", "end")
    assertThat(model["xml"].asString).isEqualTo(xml)
    val suite = data["suites"].asJsonArray.single().asJsonObject
    assertThat(suite["testClasses"].asJsonArray.map { it.asString }).containsExactly(javaClass.name, NestedFixture::class.java.name)
    val runs = suite["runs"].asJsonArray
    assertThat(runs).hasSize(2)
    assertThat(runs[0].asJsonObject["id"].asString).isEqualTo("invocation-1")
    assertThat(runs[1].asJsonObject["events"].asJsonArray).isEmpty()
    assertThat(runs[1].asJsonObject["name"].asString).isEqualTo("fixture (invocation 2)")
    val event = runs[0].asJsonObject["events"].asJsonArray.single().asJsonObject
    assertThat(event["type"].asString).isEqualTo("FLOW_NODE_START")
    assertThat(event["timestamp"].asLong).isEqualTo(123L)
    val html = Files.readString(directory.resolve("report.html"))
    assertThat(html).contains("Process test coverage", "coverage-data")
      .doesNotContain("{{__REPORT_JSON_PLACEHOLDER__}}", "src=\"./index.tsx\"")
    val embedded = html.substringAfter("type=\"application/json\">").substringBefore("</script>")
    assertThat(JsonParser.parseString(embedded)).isEqualTo(data)
  }

  @Test
  fun `events without retrievable models are retained without invented coverage totals`() {
    var snapshot: CoverageReport? = null
    val collection = CoverageCollector { snapshot = it }
    collection.forExecution(TestExecution("missing", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
      .record(ProcessEvent(EventType.FLOW_NODE_END, "end", "endEvent", "unregistered"))
    collection.close()
    val data = JsonParser.parseString(CoverageReportWriter(directory).toJson(requireNotNull(snapshot))).asJsonObject
    assertThat(data["models"].asJsonArray).isEmpty()
    assertThat(data["missingModels"].asJsonArray.map { it.asString }).containsExactly("unregistered")
  }

  @Test
  fun `rejects conflicting models and external entities`() {
    val collection = CoverageCollector {}
    val sink = collection.forExecution(TestExecution("one", listOf(javaClass), javaClass.getDeclaredMethod("fixture")))
    sink.record(ProcessEvent(EventType.FLOW_NODE_START, "start", "startEvent", "order"))
    collection.collectModels("one", modelQuery(xml))
    assertThatThrownBy { collection.collectModels("one", modelQuery(xml.replace("approve", "reject"))) }
      .isInstanceOf(IllegalArgumentException::class.java).hasMessageContaining("same key")
    assertThatThrownBy {
      CoverageModel.fromBpmn("order", "<!DOCTYPE definitions [<!ENTITY x SYSTEM 'file:///etc/passwd'>]>" + xml)
    }.isInstanceOf(org.xml.sax.SAXParseException::class.java)
    assertThatThrownBy { CoverageModel.fromBpmn("absent", xml) }
      .isInstanceOf(IllegalArgumentException::class.java)
  }

  private fun modelQuery(xml: String): ProcessTestQueryApi = mock(ProcessTestQueryApi::class.java).apply {
    `when`(getProcessModelXml("order")).thenReturn(xml)
  }

  private fun fixture() = Unit
  private class NestedFixture
}
