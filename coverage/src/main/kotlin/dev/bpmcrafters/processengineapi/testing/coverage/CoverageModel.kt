package dev.bpmcrafters.processengineapi.testing.coverage

import org.w3c.dom.Element
import org.xml.sax.InputSource
import java.io.StringReader
import java.util.List.copyOf
import javax.xml.XMLConstants
import javax.xml.parsers.DocumentBuilderFactory

/** BPMN model and its executable flow nodes and sequence flows, without engine runtime types. */
data class CoverageModel private constructor(
  val key: String,
  val xml: String,
  val flowNodeIds: List<String>,
  val sequenceFlowIds: List<String>,
) {
  val totalElementCount: Int get() = flowNodeIds.size + sequenceFlowIds.size

  companion object {
    private const val BPMN = "http://www.omg.org/spec/BPMN/20100524/MODEL"
    private val FLOW_NODES = setOf(
      "startEvent", "endEvent", "intermediateCatchEvent", "intermediateThrowEvent", "boundaryEvent",
      "task", "userTask", "serviceTask", "scriptTask", "businessRuleTask", "manualTask", "receiveTask", "sendTask",
      "subProcess", "transaction", "adHocSubProcess", "callActivity", "exclusiveGateway", "inclusiveGateway",
      "parallelGateway", "eventBasedGateway", "complexGateway",
    )

    /** Counts only the process identified by [key], including its nested subprocesses. */
    @JvmStatic
    fun fromBpmn(key: String, xml: String): CoverageModel {
      require(key.isNotBlank()) { "A process model key is required." }
      val factory = DocumentBuilderFactory.newInstance().apply {
        isNamespaceAware = true
        setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true)
        setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
        setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "")
        setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "")
        isXIncludeAware = false
        isExpandEntityReferences = false
      }
      val document = factory.newDocumentBuilder().parse(InputSource(StringReader(xml)))
      val processes = document.getElementsByTagNameNS(BPMN, "process")
      val process = (0 until processes.length).map { processes.item(it) as Element }
        .singleOrNull { it.getAttribute("id") == key }
      requireNotNull(process) { "BPMN XML must contain exactly one process with id '$key'." }
      val nodes = linkedSetOf<String>()
      val flows = linkedSetOf<String>()
      val elements = process.getElementsByTagNameNS(BPMN, "*")
      for (index in 0 until elements.length) {
        val element = elements.item(index) as Element
        if (element.localName !in FLOW_NODES && element.localName != "sequenceFlow") continue
        val id = element.getAttribute("id")
        require(id.isNotBlank()) { "Executable BPMN elements must have an id." }
        require(id !in nodes && id !in flows) { "Duplicate executable element id '$id'." }
        if (element.localName == "sequenceFlow") flows.add(id) else nodes.add(id)
      }
      return CoverageModel(key, xml, copyOf(nodes), copyOf(flows))
    }
  }
}
